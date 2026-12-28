// Änderungsprotokoll für /neu. Neueste Einträge oben. Bei jeder sichtbaren Änderung ergänzen.
// version: Semantic Versioning (docs/VERSIONIERUNG.md), Pflicht für jeden neuen Eintrag; gleich package.json beim neuesten.
// art: neu | besser | behoben
// medien (optional): Bilder (.webp) oder kurze Clips (.mp4, ohne Ton, Schleife) aus web/neu, je hell und dunkel.
// Wo ein Bild oder Clip etwas besser erklärt als Text, gehört eins dazu (Jans Wunsch).
export const CHANGELOG = [
  {
    version: '0.75.0', datum: '2026-12-28', titel: 'Transkripte gemeinsam korrigieren',
    medien: [{ hell: 'transkript-light.webp', dunkel: 'transkript-dark.webp', alt: 'Transkript im Editor: links die Stimmen mit Namen und einem Vorschlag zum Bestätigen, rechts die Abschnitte mit Zeit, Person und Text.' }],
    punkte: [
      ['neu', 'Neue Art „Transkript“: Ordnet in einer Mitschrift gemeinsam zu, wer spricht, und verbessert falsch Verstandenes, auch während das Gespräch noch läuft.'],
      ['neu', 'Untertitel aus Teams oder Zoom (.vtt, .srt) lassen sich als Transkript importieren.'],
      ['neu', 'Programme und Agenten können live mitschreiben und Namen vorschlagen. Was Menschen korrigiert haben, überschreiben sie nicht.']
    ]
  },
  {
    version: '0.74.0', datum: '2026-12-28', titel: 'Chat im Browser (Test)',
    punkte: [
      ['neu', 'Admins können unter „Personen“ jetzt einen Chat freischalten. Wer freigeschaltet ist, öffnet ihn links über „Chat“ und muss dafür nichts installieren.'],
      ['neu', 'Beim Einladen gibt es das Häkchen „Chat freischalten“. Der Login-Link führt dann direkt in den Chat.']
    ]
  },
  {
    version: '0.73.0', datum: '2026-12-28', titel: 'Dokumente im Chat gleich groß öffnen',
    punkte: [
      ['besser', 'Öffnet dein Agent ein Dokument direkt im Chat, geht es gleich groß auf. Das klappt nur in Chat-Programmen, die diese neue Funktion schon unterstützen; sonst bleibt alles wie bisher.'],
      ['besser', 'Ist ein Dokument im Chat groß geöffnet, bringt dich „Vollbild“ im Menü „…“ wieder zurück in den Chat.'],
      ['behoben', 'Im Chat geöffnete Dokumente sind jetzt hell oder dunkel wie der Chat, auch wenn dein Gerät anders eingestellt ist.']
    ]
  },
  {
    version: '0.72.0', datum: '2026-12-27', titel: 'Neues Whiteboard in Buzz',
    medien: [{ hell: 'whiteboard-buzz-light.webp', dunkel: 'whiteboard-buzz-dark.webp', alt: 'Das neue Whiteboard im Buzz-Plugin: links die Werkzeuge, auf der Fläche Notizen in drei Spalten, darüber Titel, Kommentare und PDF.' }],
    punkte: [
      ['neu', 'Das neue Whiteboard öffnet sich jetzt auch direkt in Buzz, mit Vorlagen, Moderation, Abstimmung, Timer und Stift. Dafür in Buzz das Plugin „Whiteboards“ aktualisieren.'],
      ['neu', 'Aus dem Buzz-Plugin lassen sich jetzt Bilder und Dateien bis 8 MB auf das Whiteboard legen.'],
      ['behoben', 'Exportierte Whiteboards heißen wie dein Whiteboard und nicht mehr „Untitled board“.'],
      ['behoben', 'Der Dialog zum Importieren von Dokumenten ist jetzt vollständig auf Deutsch.']
    ]
  },
  {
    version: '0.71.0', datum: '2026-12-27', titel: 'Neues Whiteboard für Workshops',
    medien: [
      { hell: 'whiteboard-workshop-light.webp', dunkel: 'whiteboard-workshop-dark.webp', alt: 'Whiteboard mit einer Retrospektive aus drei Spalten voller Notizen. Rechts ist die Moderation offen, der Mauszeiger von Berta Beispiel ist auf der Fläche zu sehen.' },
      { hell: 'whiteboard-vorlagen-light.webp', dunkel: 'whiteboard-vorlagen-dark.webp', alt: 'Auswahl der Vorlagen im Whiteboard: links Kategorien wie Agil, Strategie und Workshops, rechts Vorschaubilder, zum Beispiel Kanban-Board und Sprint-Retrospektive.' }
    ],
    punkte: [
      ['neu', 'Das Whiteboard ist neu: mit Haftnotizen, Rahmen, Mindmaps, Tabellen und 58 Vorlagen, etwa Kanban, Retrospektive und Workshop-Ablauf.'],
      ['neu', 'Moderiere direkt auf dem Whiteboard: Abstimmung mit Punkten, Umfrage, Timer und verdeckte Notizen, die du gemeinsam aufdeckst.'],
      ['neu', 'Mit dem Stift schreibst du sofort los, auch mit Druck. Der Handballen stört nicht, und der Laserpointer zeigt den anderen, was du meinst.'],
      ['neu', 'Mitnehmen als PDF, PowerPoint, PNG oder SVG. Agenten zeichnen mit und sehen das Ergebnis als Bild.'],
      ['besser', 'Deine bisherigen Whiteboards heißen jetzt „Whiteboard (klassisch)“ und funktionieren weiter. Mit „Als neues Whiteboard kopieren“ im Menü „…“ übernimmst du sie.'],
      ['besser', 'CollabHub steht jetzt unter der freien Lizenz AGPL-3.0. Den Quelltext findest du im Konto-Menü.'],
      ['behoben', 'Am Handy läuft ein langer Titel nicht mehr in die Zeile „Gespeichert“.']
    ]
  },
  {
    version: '0.70.1', datum: '2026-12-25', titel: 'Feinschliff an den Favoriten',
    punkte: [
      ['behoben', 'Auf Tablets war der leere Stern auf den Startkarten unsichtbar, reagierte aber auf Tippen. Jetzt siehst du ihn.'],
      ['besser', 'Die Filter über der Asset-Liste passen jetzt auch auf Tablets im Querformat in eine Zeile.'],
      ['besser', 'Am Handy steht in der Asset-Liste das Datum unter dem Titel. So ist vom Titel mehr zu sehen.'],
      ['behoben', 'Auf schmalen Tablets überdeckt der Zugriff nicht mehr das Datum. Die Spalte „Zugriff“ erscheint dort erst bei mehr Breite.']
    ]
  },
  {
    version: '0.70.0', datum: '2026-12-25', titel: 'Favoriten mit Stern',
    medien: [
      { hell: 'favoriten-light.webp', dunkel: 'favoriten-dark.webp', alt: 'Asset-Liste mit Sternen: Drei Assets sind als Favorit markiert und stehen links in der Seitenleiste unter „Favoriten“, zusammen mit zwei Projekten. Über der Liste der Filter „Favoriten“.' },
      { hell: 'favoriten-handy-light.webp', dunkel: 'favoriten-handy-dark.webp', alt: 'Startseite am Handy: oben der Abschnitt „Favoriten“ mit drei Assets, darunter „Weiterarbeiten“.' }
    ],
    punkte: [
      ['neu', 'Markiere Assets, die du oft brauchst, mit dem Stern: in der Asset-Liste, auf der Startseite, neben dem Titel oder im Menü „…“. Sie stehen dann oben in der Seitenleiste, am Handy oben auf der Startseite.'],
      ['neu', 'In Assets zeigt der Filter „Favoriten“ nur, was du markiert hast.'],
      ['besser', 'Auch Projekte haben jetzt den Stern statt der Nadel. Was du angeheftet hattest, ist schon Favorit.'],
      ['besser', 'Am Handy öffnet sich das Menü „…“ eines Assets von unten, mit größeren Einträgen.']
    ]
  },
  {
    version: '0.69.2', datum: '2026-12-24', titel: 'Treffer anklicken klappt immer',
    punkte: [
      ['behoben', 'Ein Klick auf einen Treffer in der Suche ging manchmal ins Leere, wenn gerade weitere Treffer nachgeladen wurden.']
    ]
  },
  {
    version: '0.69.1', datum: '2026-12-23', titel: 'Feinschliff an Startseite und Suche',
    punkte: [
      ['besser', '„Weiterarbeiten“ auf der Startseite bleibt gefüllt: zuerst, was du zuletzt offen hattest, danach die zuletzt geänderten Assets.'],
      ['besser', 'Auf der Suchseite löschst du die Eingabe mit demselben Kreuz wie in der Suche oben, und die Tabulatortaste hält nicht mehr am leeren Listenbereich.']
    ]
  },
  {
    version: '0.69.0', datum: '2026-12-23', titel: 'Suche oben in der Titelleiste, kurzes Willkommen',
    medien: [
      { hell: 'titelleiste-light.webp', dunkel: 'titelleiste-dark.webp', alt: 'Startseite mit der neuen Titelleiste: Unter dem Suchfeld mit dem Wort „wasser“ stehen ein Projekt und mehrere Assets, rechts daneben Hilfe und Konto.' },
      { hell: 'willkommen-light.webp', dunkel: 'willkommen-dark.webp', alt: 'Das Fenster „Willkommen bei CollabHub“ über der Startseite, Schritt 1 von 3, mit einem Link zur Hilfe.' }
    ],
    punkte: [
      ['neu', 'Das Suchfeld steht jetzt oben in einer Titelleiste. Du tippst direkt hinein, und die Treffer klappen darunter auf.'],
      ['besser', 'Hilfe und dein Konto findest du oben rechts statt unten in der Seitenleiste.'],
      ['neu', 'In Assets öffnet eine Lupe oben in der Leiste die Suche.'],
      ['neu', 'Wer neu dazukommt, sieht auf der Startseite ein kurzes Willkommen in drei Schritten. In der Hilfe kannst du es jederzeit wieder ansehen.']
    ]
  },
  {
    version: '0.68.2', datum: '2026-12-23', titel: 'Ruhigerer erster Besuch',
    punkte: [
      ['behoben', 'Wer sich zum ersten Mal anmeldet, sieht keine Neuigkeiten mehr aus der Zeit zwischen Einladung und erster Anmeldung.']
    ]
  },
  {
    version: '0.68.1', datum: '2026-12-23', titel: 'Deutlicher Hinweis beim Verbinden',
    punkte: [
      ['besser', 'Bevor du ein Buzz-Plugin mit deinem Konto verbindest, steht jetzt gut sichtbar da, worauf du achten musst: Hat dir eine andere Person den Link geschickt, verbinde nicht.']
    ]
  },
  {
    version: '0.68.0', datum: '2026-12-23', titel: 'Schnellsuche: Treffer schon beim Tippen',
    medien: [{ hell: 'schnellsuche-light.webp', dunkel: 'schnellsuche-dark.webp', alt: 'Die Schnellsuche über der Startseite: Zum Wort „wasser“ stehen ein Projekt und mehrere Assets untereinander, das Suchwort ist grün markiert.' }],
    punkte: [
      ['neu', 'Die Suche zeigt Treffer, während du tippst, und markiert das Suchwort deutlich. Du öffnest sie links über „Suchen“ oder mit ⌘K beziehungsweise Strg+K, auch mitten in einem Asset.'],
      ['neu', 'Gefunden werden jetzt auch Projekte, Skills und deine Agenten.'],
      ['besser', 'Mehrere Wörter dürfen in beliebiger Reihenfolge stehen, „padagogisch“ findet „pädagogisch“, und Treffer im Titel stehen oben.']
    ]
  },
  {
    version: '0.67.0', datum: '2026-12-23', titel: 'Neues auf einen Blick',
    medien: [{ hell: 'wasneu-light.webp', dunkel: 'wasneu-dark.webp', alt: 'Startseite mit dem Fenster „Neu seit deinem letzten Besuch“: ein Bild, kurze Punkte dazu und unten „Weiter“.' }],
    punkte: [
      ['neu', 'CollabHub merkt sich, was du schon kennst. Kommt etwas dazu, zeigt dir die Startseite beim nächsten Besuch kurz, was neu ist, Schritt für Schritt zum Durchblättern.'],
      ['neu', 'Einmal geschlossen, bleibt das Fenster zu, auch auf deinen anderen Geräten. Nachlesen kannst du alles unter „Was ist neu“.']
    ]
  },
  {
    version: '0.66.0', datum: '2026-12-23', titel: 'Neue Farben für den Dunkelmodus',
    medien: [{ hell: 'petrolnacht-light.webp', dunkel: 'petrolnacht-dark.webp', alt: 'Whiteboard „Projekttag Wasser“: drei Zettel nebeneinander, darunter ein Ablauf aus Frage, Versuch und Ergebnis.' }],
    punkte: [
      ['besser', 'Der Dunkelmodus hat jetzt ein dunkles Petrol statt Grau. Hell bleibt alles, wie es war.'],
      ['besser', 'Zettel auf dem Whiteboard bleiben im Dunkelmodus gelb und gut lesbar, statt braun zu werden.']
    ]
  },
  {
    version: '0.65.0', datum: '2026-12-23', titel: 'Whiteboard: mit dem Stift zeichnen',
    medien: [{ hell: 'stift-light.webp', dunkel: 'stift-dark.webp', alt: 'Whiteboard auf dem Tablet: eine mit dem Stift gezeichnete Welle, deren Strich mit dem Druck dicker wird. In der Werkzeugleiste ist der Stift-Modus eingeschaltet.' }],
    punkte: [
      ['besser', 'Mit dem Apple Pencil oder einem anderen Stift schreibst du auf dem Whiteboard sofort los, ohne erst ein Werkzeug zu wählen.'],
      ['neu', 'Während du mit dem Stift arbeitest, verschiebt ein Finger die Fläche. Der Handballen stört dabei nicht.']
    ]
  },
  {
    version: '0.64.0', datum: '2026-12-22', titel: 'CollabHub als App installieren',
    medien: [{ hell: 'installieren-light.webp', dunkel: 'installieren-dark.webp', alt: 'Zwei Handybildschirme: links die Startseite von CollabHub, rechts der Hinweis „Du bist offline“ mit dem Knopf „Erneut versuchen“.' }],
    punkte: [
      ['neu', 'Du kannst CollabHub auf Handy, Tablet und Computer wie eine App ablegen, mit eigenem Symbol und eigenem Fenster. Wie das geht, steht in der Hilfe unter „Als App installieren“.'],
      ['neu', 'Ohne Internet zeigt CollabHub einen klaren Hinweis und einen Knopf zum erneuten Versuchen. Deine Assets werden dafür nicht auf dem Gerät gespeichert.']
    ]
  },
  {
    version: '0.63.2', datum: '2026-12-22', titel: 'Diagramme in Texten: besser lesbar',
    punkte: [
      ['besser', 'Diagramme in Texten sind besser lesbar, vor allem im dunklen Modus. Beschriftungen an Pfeilen stehen frei, und Mindmaps sind übersichtlicher angeordnet.'],
      ['behoben', 'Ein Diagramm lädt keine Bilder von fremden Servern mehr nach.']
    ]
  },
  {
    version: '0.63.1', datum: '2026-12-22', titel: 'Fehlerbehebungen: Bilder in Buzz, Rückgängig in Lerneinheiten',
    punkte: [
      ['behoben', 'Folien mit hochgeladenen Bildern zeigen in Buzz jetzt wieder ihre Miniaturen und lassen sich als PowerPoint und PDF herunterladen.'],
      ['behoben', 'Lerneinheiten: „Rückgängig“ holt einen gelöschten Block zurück, ohne die Änderungen kurz davor mit zu verwerfen.']
    ]
  },
  {
    version: '0.63.0', datum: '2026-12-22', titel: 'Präsentationen: eigene Vorlage aus PowerPoint',
    medien: [{ hell: 'praesentation-pptx-light.webp', dunkel: 'praesentation-pptx-dark.webp', alt: 'Dialog „Eigene Vorlagen“: links vier Folien im neuen Design als Vorschau, rechts Name, Farben, Schriften und Logo aus der PowerPoint-Datei.' }],
    punkte: [
      ['neu', 'Lade eine PowerPoint-Datei hoch, und CollabHub macht daraus deine Vorlage: mit Farben, Schriften, Logo und Hintergrund. Du findest das im Menü „…“ unter „Eigene Vorlagen“.'],
      ['neu', 'Vor dem Speichern siehst du eine Vorschau und kannst alles anpassen. Texte bleiben auf jeder Farbe gut lesbar.'],
      ['neu', 'Nur du siehst deine Vorlagen in der Auswahl. Wer eine Präsentation damit öffnet, sieht sie im richtigen Design.'],
      ['neu', 'Agenten legen mit presenton_vorlage eine Vorlage aus einer PowerPoint-Datei an.'],
      ['behoben', 'Die Werkzeugleiste passt jetzt auch in schmalere Fenster. Bisher lag die Vorlagenauswahl dort teils unter der Rasteransicht.']
    ]
  },
  {
    version: '0.62.0', datum: '2026-12-22', titel: 'Präsentationen: Folien frei gestalten',
    medien: [{ hell: 'praesentation-frei-light.webp', dunkel: 'praesentation-frei-dark.webp', alt: 'Präsentation mit einer frei gestalteten Folie: Formen, Pfeile und Texte einzeln platziert. Offen ist das Menü „Anordnen“ mit Layout auflösen, Ausrichten und Verteilen.' }],
    punkte: [
      ['neu', 'Jede Vorlage hat jetzt eine leere Folie und „Nur Titel“. Darauf platzierst du Texte, Bilder und Formen, wo du willst.'],
      ['neu', '„Anordnen → Layout auflösen“ macht aus einer fertigen Folie einzelne Teile zum Verschieben. „Layout“ ordnet den Inhalt wieder ein.'],
      ['neu', 'Teile ausrichten und verteilen, mit den Pfeiltasten verschieben, alles auswählen und duplizieren. Neue Formen: Linie und Rechteck mit scharfen Ecken.'],
      ['neu', 'Agenten platzieren Texte, Bilder und Formen frei auf der Folie, auf Wunsch auch als Schaubild.'],
      ['behoben', 'Die Entf-Taste löscht das gewählte Teil und nicht mehr die ganze Folie. Der Hintergrund lässt sich nicht mehr versehentlich verschieben.']
    ]
  },
  {
    version: '0.61.0', datum: '2026-12-22', titel: 'Präsentationen: sechs neue Vorlagen, Beispieltexte auf Deutsch',
    medien: [{ hell: 'praesentation-vorlagen-light.webp', dunkel: 'praesentation-vorlagen-dark.webp', alt: 'Sechs Folien aus den neuen Vorlagen: Welle in Weiß und Blau, Natur in Grün, Nacht in dunklem Blau, Glut in Schwarz und Orange, Leicht in Hellblau und Klassisch mit Serifenschrift und Grün.' }],
    punkte: [
      ['neu', 'Sechs weitere Vorlagen mit zusammen über 130 Layouts: Welle, Natur, Leicht, Klassisch, Nacht und Glut. Du wählst sie in der Leiste unter „Vorlage“.'],
      ['besser', 'Die Beispieltexte in „Allgemein“, „Modern“ und „Executive“ sind jetzt deutsch, Zahlen stehen in deutscher Schreibweise.'],
      ['besser', 'Leere Bildfelder zeigen ein Bildsymbol statt einer englischen Aufschrift.']
    ]
  },
  {
    version: '0.60.0', datum: '2026-12-22', titel: 'Präsentationen: Bilder bei MUNDO suchen',
    medien: [{ hell: 'praesentation-mundo-light.webp', dunkel: 'praesentation-mundo-dark.webp', alt: 'Dialog „Bild einfügen“ mit dem Knopf „Vom Gerät hochladen“, einem Suchfeld für MUNDO und Treffern als Kacheln. Unter jedem Bild stehen Titel, Lizenz und Urheber.' }],
    punkte: [
      ['neu', 'Der Knopf „Bild“ sucht jetzt auch bei MUNDO, der freien Mediathek der Länder. Auch vorhandene Bilder auf der Folie ersetzt du so.'],
      ['neu', 'Titel, Urheber und Lizenz stehen automatisch als Bildnachweis auf der Folie. Löschst du das Bild, verschwindet auch der Nachweis.'],
      ['neu', 'Du siehst nur Bilder, die du bearbeiten darfst. MUNDO erfährt nicht, wer sucht.'],
      ['neu', 'Agenten finden Bilder mit mundo_suche und holen sie mit mundo_bild.']
    ]
  },
  {
    version: '0.59.0', datum: '2026-12-22', titel: 'Präsentationen: Diagramme, Infografiken, Formeln und Icons einfügen',
    medien: [{ hell: 'praesentation-einfuegen-light.webp', dunkel: 'praesentation-einfuegen-dark.webp', alt: 'Dialog „Einfügen“ im Folieneditor mit den Reitern Tabelle, Diagramm, Infografik, Formel und Icon. Offen ist Infografik mit Vorschauen wie Zeitstrahl, Meilensteine und Fahrplan in den Farben der Vorlage.' }],
    punkte: [
      ['neu', 'Der Knopf „Element“ fügt Tabellen, Diagramme, Infografiken, Formeln und Icons auf der Folie ein, gleich in den Farben der Vorlage.'],
      ['neu', 'Über 1500 Icons lassen sich mit deutschen oder englischen Wörtern suchen. Auch vorhandene Icons tauschst du so aus.'],
      ['besser', 'Die Werkzeugleisten und Dialoge für Diagramme, Tabellen, Formen und Bilder sind jetzt deutsch.'],
      ['behoben', 'Formeln erscheinen auch in der Miniatur, beim Präsentieren und im öffentlichen Link.']
    ]
  },
  {
    version: '0.58.1', datum: '2026-12-22', titel: 'PDF auch in den Buzz-Plugins',
    punkte: [
      ['neu', 'Tabellen, Tickets und Whiteboards speicherst du jetzt auch in Buzz mit einem Klick als PDF. Dafür das Plugin in Buzz einmal aktualisieren.'],
      ['behoben', 'Im PDF einer Datenbank brechen lange Texte in den Einträgen um, statt am Seitenrand abgeschnitten zu werden.'],
      ['behoben', 'Sicherheit: Exporte wie PDF, Excel und CSV werden unterwegs nirgends mehr zwischengespeichert. Jeder Abruf prüft wieder Anmeldung und Freigabe.']
    ]
  },
  {
    version: '0.58.0', datum: '2026-12-22', titel: 'Export: fertige PDFs für alle Arten und ganze Projekte',
    medien: [{ hell: 'export-projekt.webp', dunkel: 'export-projekt.webp', alt: 'Seiten eines Projekt-PDFs: Deckblatt mit Inhaltsverzeichnis, Text, Tabelle, Folien und Whiteboard' }],
    punkte: [
      ['neu', 'Texte, Tabellen, Datenbanken, Folien, Präsentationen, Whiteboards und Skills lassen sich direkt als PDF herunterladen, ohne Druckdialog. Du findest das im „…“-Menü.'],
      ['neu', 'Ein ganzes Projekt gibt es als ein PDF mit Deckblatt, Inhaltsverzeichnis, Lesezeichen und durchgehenden Seitenzahlen, oder als ZIP mit einzelnen PDFs.'],
      ['besser', 'Breite Tabellen wählen das passende Papier. Was dann noch nicht passt, wird auf mehrere Seiten verteilt, mit der ersten Spalte vorn. Überschriften wiederholen sich auf jeder Seite.'],
      ['neu', 'Agenten nennen dir mit „export“ die Download-Links in allen Formaten.']
    ]
  },
  {
    version: '0.57.0', datum: '2026-12-22', titel: 'Präsentationen öffentlich teilen',
    medien: [{ hell: 'praesentation-oeffentlich-light.webp', dunkel: 'praesentation-oeffentlich-dark.webp', alt: 'Öffentliche Ansicht einer Präsentation: oben Titel, Knopf „Präsentieren“ und der Hinweis „Nur lesen“, darunter die Folien untereinander.' }],
    punkte: [
      ['neu', 'Auch Präsentationen haben jetzt einen öffentlichen Link, auf Wunsch mit Passcode und Ablaufdatum. Du legst ihn unter „Teilen“ an.'],
      ['neu', 'Wer den Link hat, sieht die Folien und kann sie im Vollbild präsentieren. Notizen, Kommentare und ausgeblendete Folien bleiben privat.'],
      ['besser', 'Frühere Fassungen einer Präsentation siehst du jetzt als Folien statt nur als Text.']
    ]
  },
  {
    version: '0.56.0', datum: '2026-12-22', titel: 'Weitere Folientypen im FWU-Master',
    medien: [{ hell: 'folien-fwu-layouts-light.webp', dunkel: 'folien-fwu-layouts-dark.webp', alt: 'Folieneditor mit der Vorlage FWU: Folie „Pilotschulen“ mit sechs Kacheln, zwei davon mit Bild. Links Titelfolie hell, Inhaltsverzeichnis und Kapitelfolien mit Bild, rechts die Layout-Auswahl mit den neuen Folientypen.' }],
    punkte: [
      ['neu', 'Neun weitere Folientypen aus dem FWU-Master: Titelfolie hell, Kapitel mit Bild (orange und hell), Inhaltsverzeichnis, Text mit Quellen, plakativer Text, Text und Galerie, Bild und Text, Bild mit Textbox. Sie stehen nur beim FWU-Master zur Wahl.'],
      ['neu', 'Das Inhaltsverzeichnis füllt sich von selbst aus den Kapitelfolien, mit Nummer, Titel und Foliennummer.'],
      ['neu', 'Galerie: bis zu sechs Kacheln mit Text oder Bild; „Bild als Kachel“ lädt ein Bild hoch und hängt es an.'],
      ['besser', 'Auch im PowerPoint-Export und für Agenten (MCP) verfügbar.'],
      ['behoben', 'Lange Layout-Namen brechen in der Layout-Auswahl jetzt um, statt den Seitenbereich zu verbreitern.']
    ]
  },
  {
    version: '0.55.0', datum: '2026-12-22', titel: 'Neu: Arten sind Plugins',
    punkte: [
      ['neu', 'Text, Tabelle, Whiteboard und alle anderen Arten sind jetzt Plugins. Alle bisherigen sind eingeschaltet.'],
      ['neu', 'Admins schalten Arten unter „Plugins“ im Konto-Menü aus und wieder ein. Vorhandene Assets bleiben erhalten und lassen sich weiter bearbeiten.'],
      ['neu', 'Eigene Arten lassen sich als Plugin ergänzen, mit Editor, Werkzeugen für Agenten, Import, Export und öffentlicher Ansicht. Anleitung und Beispiel liegen im Repository.']
    ]
  },
  {
    version: '0.54.0', datum: '2026-12-22', titel: 'Hilfe zu allen Modulen und Plugins',
    medien: [{ hell: 'hilfe-light.webp', dunkel: 'hilfe-dark.webp', alt: 'Hilfeseite mit Karten für Text, Tabelle, Präsentation, Whiteboard, Datenbank, Lerneinheit, Folien, App und Skill.' }],
    punkte: [
      ['neu', 'Die Hilfe erklärt jetzt jedes Modul: wofür es gut ist, wie du anfängst, was es kann und wie du es herunterlädst. Dazu gibt es Beispielaufträge für deinen Agenten zum Kopieren.'],
      ['neu', 'Eigene Seiten zu Projekten, Teilen, Kommentaren, Versionen und Papierkorb.'],
      ['neu', 'Die Buzz-Plugins sind erklärt: verbinden, Zugriff im Kanal, Tabellen, Tickets, Folien, Whiteboards und Kalender.'],
      ['neu', 'Im „…“-Menü jedes Assets führt „Hilfe zu …“ direkt zur passenden Seite.'],
      ['besser', 'Die Anleitungen zum Einbinden von Agenten stehen weiter auf der Hilfeseite, unter den Modulen.']
    ]
  },
  {
    version: '0.53.1', datum: '2026-12-22', titel: 'Vorschläge und Verknüpfungen zuverlässiger',
    punkte: [
      ['behoben', 'Texte: Ändert jemand genau die Stelle, für die du gerade etwas vorschlägst, bleibt dein Vorschlag mit dem Hinweis „Passt nicht mehr“ stehen. Bisher rutschte die fremde Änderung in deinen Vorschlag.'],
      ['behoben', 'Datenbank: Beim Verknüpfen von Assets in einem Eintrag geht der Klick auf einen Treffer nicht mehr verloren, wenn gerade neue Suchergebnisse eintreffen.']
    ]
  },
  {
    version: '0.53.0', datum: '2026-12-22', titel: 'Buzz: Neue im Kanal bestätigt die Besitzer:in',
    punkte: [
      ['neu', 'Meldet das Buzz-Plugin eines Mitglieds neue Personen im Kanal, bekommen sie nicht mehr sofort Zugriff. Sie stehen unter „Teilen“ bzw. bei den Mitgliedern des Projekts als „Warten auf deine Bestätigung“, und du bestätigst sie oder lehnst ab.'],
      ['neu', 'Am Knopf „Teilen“ und am Reiter „Mitglieder“ siehst du, wie viele warten.'],
      ['besser', 'Gleicht dein eigenes Plugin ab, gilt wie bisher deine Liste sofort. Andere Mitglieder können niemanden mehr hinzufügen oder entfernen.']
    ]
  },
  {
    version: '0.52.0', datum: '2026-12-22', titel: 'Texte: Vorschläge statt sofort ändern',
    medien: [{ hell: 'text-vorschlaege-light.webp', dunkel: 'text-vorschlaege-dark.webp', alt: 'Elternbrief mit drei Vorschlägen: Neues ist grün unterstrichen, Gelöschtes rot durchgestrichen. Rechts Karten mit Grund und den Knöpfen Annehmen und Ablehnen.' }],
    punkte: [
      ['neu', 'Im Modus „Vorschlagen“ änderst du einen Text, ohne ihn gleich zu ändern. Andere sehen, was neu ist und was wegfällt, und nehmen es an oder lehnen es ab.'],
      ['neu', 'Vorschläge stehen bei den Kommentaren, einzeln oder alle auf einmal. Am Handy gehst du sie unten nacheinander durch.'],
      ['neu', 'Agenten können Änderungen mit einem Grund vorschlagen. Annehmen können nur Menschen.'],
      ['neu', 'Jede Entscheidung lässt sich rückgängig machen. Vor „Alle annehmen“ wird der Stand als Version gesichert.']
    ]
  },
  {
    version: '0.51.0', datum: '2026-12-22', titel: 'Texte: direkt im fertigen Text schreiben',
    medien: [{ hell: 'text-direkt-light.webp', dunkel: 'text-direkt-dark.webp', alt: 'Elternbrief im Editor: Überschriften, abgehakte Aufgaben und eine Tabelle, in der gerade eine Zelle bearbeitet wird. Darüber die Leiste mit Zeile, Spalte und Ausrichten.' }],
    punkte: [
      ['neu', 'Du schreibst jetzt direkt im fertigen Text, ohne Sternchen und Rauten. Gespeichert wird weiter Markdown.'],
      ['neu', 'Tabellen bearbeitest du in der Zelle: Tab springt weiter, über der Tabelle fügst du Zeilen und Spalten ein.'],
      ['neu', 'Bilder kannst du anklicken, verkleinern, beschreiben und ersetzen. Beim Hochladen siehst du den Fortschritt.'],
      ['neu', '„/“ am Zeilenanfang öffnet ein Menü mit Überschriften, Listen, Tabelle, Bild und mehr.'],
      ['neu', 'Oben rechts wählst du den Modus: Bearbeiten, Nur lesen oder Markdown-Quelltext.']
    ]
  },
  {
    version: '0.50.0', datum: '2026-12-22', titel: 'Tabellen: bedingte Formatierung',
    medien: [{ hell: 'tabelle-bedingt-light.webp', dunkel: 'tabelle-bedingt-dark.webp', alt: 'Tabelle „Aufgaben 8b“: erledigte Zeilen sind grün, ein überfälliges Datum ist rot und fett, Punkte unter 10 sind gelb. Rechts stehen die drei Regeln mit Bereich, Bedingung und Zahl der Zellen.' }],
    punkte: [
      ['neu', 'Zellen färben sich nach ihrem Wert: größer, kleiner, zwischen, gleich, enthält, Datum vor oder nach heute, leer, doppelt oder eine eigene Formel. Du findest es unter „Einfügen“ oder per Rechtsklick.'],
      ['neu', 'Auf Wunsch färbt eine Regel die ganze Zeile, zum Beispiel grün, sobald der Status „Erledigt“ ist. Was sie trifft, siehst du schon beim Einstellen.'],
      ['neu', 'Regeln wachsen mit neuen Zeilen mit und rücken beim Einfügen oder Löschen nach. Passen mehrere, gilt die oberste; die Reihenfolge änderst du mit dem Pfeil.'],
      ['neu', 'Excel: Regeln kommen beim Import mit und stehen im Export als echte bedingte Formatierung.'],
      ['neu', 'Agenten legen Regeln mit sheet_format an.']
    ]
  },
  {
    version: '0.49.0', datum: '2026-12-22', titel: '„75 Jahre FWU“ ist abschaltbar',
    medien: [
      { hell: 'fwu-75-light.webp', dunkel: 'fwu-75-dark.webp', alt: 'Titelfolie im FWU-Master ohne Jubiläumslogo unten links. Rechts im Bereich Design ist „75 Jahre FWU“ auf der Titelfolie nicht angehakt.' }
    ],
    punkte: [
      ['neu', 'Folien im FWU-Master: Unter „Design“ blendest du „75 Jahre FWU“ auf der Titelfolie aus.'],
      ['neu', 'Präsentation mit der Vorlage FWU: Im Menü „…“ blendest du das 75-Jahre-Logo auf allen Titelfolien aus und wieder ein.'],
      ['neu', 'Das gilt auch beim Präsentieren, in PowerPoint und PDF. Agenten schalten es mit slides_theme (showLogo2) oder presenton_edit (jubilaeum).']
    ]
  },
  {
    version: '0.48.0', datum: '2026-12-22', titel: 'Texte: Formeln, Diagramme und Hinweise',
    medien: [{ hell: 'text-inhalte-light.webp', dunkel: 'text-inhalte-dark.webp', alt: 'Vorschau eines Textes mit Inhaltsverzeichnis, Formel, zwei farbigen Hinweisen und einem Ablaufdiagramm.' }],
    punkte: [
      ['neu', 'Im Text gibt es ein Menü „Einfügen“: Formel, Diagramm, Hinweis, Fußnote, Inhaltsverzeichnis und mehr. Am Handy steht alles unter „Formate“.'],
      ['neu', 'Formeln schreibst du in LaTeX, Diagramme in Mermaid. Beides erscheint in der Vorschau, in geteilten Links und beim Drucken.'],
      ['neu', 'Im Word-Export sind Formeln echte Word-Formeln. Diagramme stehen dort vorerst als Quelltext.']
    ]
  },
  {
    version: '0.47.0', datum: '2026-12-22', titel: 'Neu: Ordner in Projekten',
    medien: [{ hell: 'ordner-light.webp', dunkel: 'ordner-dark.webp', alt: 'Projektseite mit den Ordnern „Stationen“ und „Für die Eltern“ über den Assets, darunter „Asset hinzufügen“ und „Ordner anlegen“.' }],
    punkte: [
      ['neu', 'Projekte haben jetzt Ordner. Assets ziehst du hinein oder verschiebst sie über „… › Verschieben nach“, auch am Handy.'],
      ['neu', 'Löschst du einen Ordner, bleiben seine Assets erhalten und liegen danach direkt im Projekt.'],
      ['neu', 'Agenten legen Ordner an und sortieren Assets ein. Im ZIP-Export und in Kopien bleiben die Ordner erhalten.']
    ]
  },
  {
    version: '0.46.0', datum: '2026-12-22', titel: 'Texte: Bilder, Aufgaben, Word und PDF',
    medien: [
      { hell: 'text-alltag-light.webp', dunkel: 'text-alltag-dark.webp', alt: 'Text-Editor mit Schreiben und Vorschau nebeneinander: Aufgaben zum Abhaken, eine Tabelle und Fußnoten.' },
      { hell: 'text-formate-light.webp', dunkel: 'text-formate-dark.webp', alt: 'Text-Editor am Handy: Blatt „Format“ mit Absatz, Liste, Schrift und Einfügen.' }
    ],
    punkte: [
      ['neu', 'Bilder in Texte einfügen: aus der Zwischenablage, hineinziehen oder über das Bild-Symbol wählen.'],
      ['neu', 'Kopierst du formatierten Text aus Word, Google Docs oder dem Web, bleiben Überschriften, Listen, Tabellen und Links erhalten.'],
      ['neu', 'Aufgaben lassen sich in der Vorschau abhaken.'],
      ['neu', 'Texte als Word-Datei laden oder als PDF sichern, im Menü „…“.'],
      ['neu', 'Handy: Das Blatt „Format“ zeigt alle Formate, auch Überschriften, Aufgaben und Tabellen.'],
      ['besser', 'Tab rückt Listenpunkte ein und springt in Tabellen zur nächsten Zelle. Die Leiste zeigt, welche Formate gerade gelten, und die Suche ist auf Deutsch.'],
      ['besser', 'Aus „KI-CollabHub“ wird „CollabHub“, überall in der Oberfläche, in Exporten und in den Anleitungen für Agenten. Verbundene Agenten laufen unverändert weiter.'],
      ['besser', 'Der Browser-Tab sagt genau, wo du bist, zum Beispiel „Elternbrief · Text“ oder „Mitglieder · Projektwoche“. Benennt jemand ein Asset um, ändert sich der Titel bei allen sofort.'],
      ['behoben', 'Fußnoten erscheinen als Fußnoten statt als kaputter Link.'],
      ['behoben', 'Wer eine Liste mit Enter beendet, schreibt danach in einem neuen Absatz weiter. Zitate stehen in der Vorschau in der Textspalte.']
    ]
  },
  {
    version: '0.44.1', datum: '2026-12-22', titel: 'FWU-Folien mit den Schriften des Masters',
    medien: [
      { hell: 'fwu-schrift-light.webp', dunkel: 'fwu-schrift-dark.webp', alt: 'Folien im FWU-Master: Inhaltsfolie mit der Kapitelnummer 01 in JetBrains Mono fett, Titel und Text in Rethink Sans.' }
    ],
    punkte: [
      ['behoben', 'Folien und Präsentationen im FWU-Design: Kapitel- und Foliennummern stehen jetzt wie im FWU-Master in JetBrains Mono fett.'],
      ['behoben', 'Überzeile, Datum, Kapiteltext, Beschreibung und Fußzeile sind etwas kräftiger (Rethink Sans Medium).'],
      ['besser', 'Das gilt auch für bestehende Foliensätze und den PowerPoint-Export. In PowerPoint müssen Rethink Sans und JetBrains Mono installiert sein, sonst nimmt es eine Ersatzschrift.']
    ]
  },
  {
    version: '0.44.0', datum: '2026-12-22', titel: 'Folien und Präsentationen klassifizieren',
    medien: [
      { hell: 'klassifizierung-light.webp', dunkel: 'klassifizierung-dark.webp', alt: 'Titelfolie im FWU-Design: unten links die Skala aus vier Quadraten, drei davon gefüllt, darunter „Vertraulich“. Oben neben dem Titel steht dieselbe Stufe als Knopf.' },
      { hell: 'klassifizierung-auswahl-light.webp', dunkel: 'klassifizierung-auswahl-dark.webp', alt: 'Dialog „Klassifizierung“: fünf Möglichkeiten mit kurzer Erklärung und Skala aus vier Quadraten.' }
    ],
    punkte: [
      ['neu', 'Foliensätze kennzeichnen: Öffentlich, Intern, Vertraulich oder Streng vertraulich, wie für ISO 27001 üblich. Unten links auf jeder Folie steht das Wort mit einer Skala aus vier Quadraten, auch beim Präsentieren, in PowerPoint und PDF.'],
      ['neu', 'Die Stufe siehst und änderst du oben neben dem Titel, in Folien und Präsentationen gleich. Es ist nur eine Kennzeichnung: Wer den Satz öffnen darf, regelst du weiter unter „Teilen“.'],
      ['neu', 'Agenten sehen die Stufe und setzen sie mit slides_theme oder presenton_edit (klasse).']
    ]
  },
  {
    version: '0.43.0', datum: '2026-12-22', titel: 'FWU-Folien zeigen immer das heutige Datum',
    medien: [
      { hell: 'fwu-datum-light.webp', dunkel: 'fwu-datum-dark.webp', alt: 'Folien im FWU-Master: Titelfolie mit dem heutigen Datum unten rechts, daneben im Bereich Design die Auswahl „Datum“ mit „Automatisch (heute)“.' }
    ],
    punkte: [
      ['neu', 'Folien im FWU-Master: Das Datum auf der Titelfolie ist immer der heutige Tag. Unter „Design“ kannst du stattdessen festen Text oder kein Datum wählen. Ein schon eingetragenes Datum bleibt, bis du umstellst.'],
      ['neu', 'Folien: {datum} in der Fußzeile zeigt den heutigen Tag auf jeder Folie.'],
      ['neu', 'Präsentation mit der Vorlage FWU: Wo bisher der Platzhalter „Datum“ stand, steht jetzt der heutige Tag. Überschreibst du ihn, bleibt dein Text.'],
      ['neu', 'Im PowerPoint-Export wird daraus ein Datumsfeld, das PowerPoint selbst aktualisiert.']
    ]
  },
  {
    version: '0.42.1', datum: '2026-12-22', titel: 'Kleinigkeiten an Versionen, Menü und Papierkorb',
    punkte: [
      ['besser', 'Versionen von Präsentation, Skill und App: Der Hinweis sagt jetzt, dass du nur den Text siehst und die Gestaltung beim Wiederherstellen erhalten bleibt.'],
      ['behoben', 'Handy: Bei offenem Menü ist unten „Mehr“ hervorgehoben statt der Seite dahinter.'],
      ['behoben', 'Handy: Der Status eines Skills im Projekt steht bündig unter dem Text.'],
      ['besser', 'Papierkorb: Vor dem Hinweis zu den 30 Tagen steht ein Symbol statt eines Emojis.']
    ]
  },
  {
    version: '0.42.0', datum: '2026-12-22', titel: 'Frühere Fassungen direkt ansehen, Projekte und Menü aufgeräumt',
    medien: [
      { hell: 'fassung-light.webp', dunkel: 'fassung-dark.webp', alt: 'Text „Elternbrief Projektwoche“ in einer früheren Fassung: oben ein blauer Hinweis „Nur zum Ansehen“ mit den Knöpfen „Zur aktuellen“ und „Wiederherstellen“, rechts die Liste der Versionen nach Tagen.' },
      { hell: 'projektkarten-light.webp', dunkel: 'projektkarten-dark.webp', alt: 'Seite „Projekte“: oben zwei angeheftete Projekte, darunter weitere, jeweils mit Beschreibung, Zahl der Assets und Mitgliedern.' }
    ],
    punkte: [
      ['neu', 'Versionen: Ein Klick zeigt die frühere Fassung an Stelle des Dokuments. Alle anderen sehen weiter die aktuelle. „Wiederherstellen“ sichert vorher den jetzigen Stand.'],
      ['besser', 'Versionen stehen nach Tagen sortiert, mit Personen und Uhrzeit.'],
      ['besser', 'Projekte: Angeheftete stehen oben, anheften kannst du direkt auf der Karte.'],
      ['besser', 'Skills im Projekt: Du siehst sofort, welche geprüft sind und ob Mitglieder sie nutzen können.'],
      ['besser', 'Das Menü unter deinem Namen hat Symbole und Gruppen. Auf dem Handy ist „Mehr“ eine eigene Seite.'],
      ['besser', 'Assets als Kacheln sind gleich hoch und zeigen nur noch Titel, Art und Zeit.'],
      ['besser', 'Karten haben überall einen gleichmäßigen, dünnen Rand statt einer farbigen Kante.'],
      ['besser', 'Tabelle: Namen anderer Personen stehen neben der Zelle statt darin. Auf dem Handy sind die Zeilen höher.'],
      ['behoben', 'Lerneinheit: Die Marke „Kopf“ verdeckte die Zeile mit Klasse und Fach.']
    ]
  },
  {
    version: '0.41.0', datum: '2026-12-22', titel: 'Tabelle, Folien und Whiteboard: derselbe ruhige Kopf',
    medien: [
      { hell: 'kopf-folien-light.webp', dunkel: 'kopf-folien-dark.webp', alt: 'Foliensatz „Einführung für die Klassen“: oben Titel, Projekt und „Gespeichert“, rechts Teilen und der grüne Knopf „Präsentieren“. Darunter eine Werkzeugzeile, links die Folien, rechts die Layouts.' },
      { hell: 'kopf-tabelle-light.webp', dunkel: 'kopf-tabelle-dark.webp', alt: 'Tabelle „Materialliste und Kosten“ mit geöffnetem Menü „Einfügen“: Auswahl, Diagramm, Pivot-Tabelle und Farbskala.' }
    ],
    punkte: [
      ['besser', 'Tabellen, Folien, Präsentationen, Whiteboards, Lerneinheiten, Skills und Apps haben jetzt denselben Kopf wie Texte. Darunter stehen nur die Werkzeuge der jeweiligen Art.'],
      ['besser', 'Tabelle: Auswahl, Diagramm, Pivot-Tabelle und Farbskala stehen unter „Einfügen“. Rückgängig und Wiederholen sind Knöpfe.'],
      ['besser', 'Folien: „Präsentieren“ ist der grüne Knopf oben. Daneben wählst du „Von Anfang an“ oder „Mit Referentenansicht“. F5 startet jetzt ab der aktuellen Folie, Umschalt und F5 von vorn.'],
      ['besser', 'Folien: Schriftwerkzeuge erscheinen erst, wenn Text ausgewählt ist. Rechts ist immer nur eine Leiste offen.'],
      ['besser', 'Herunterladen (Excel, CSV, PowerPoint, PDF) steht überall im „…“-Menü.'],
      ['besser', 'Auf dem Handy liegen Formelzeile und Werkzeuge der Tabelle unten, bei Folien siehst du Folie, Notizen und Folienleiste untereinander.']
    ]
  },
  {
    version: '0.40.0', datum: '2026-12-22', titel: 'Präsentationen: sehen, wer auf welcher Folie arbeitet',
    medien: [
      { hell: 'folien-anwesenheit-light.webp', dunkel: 'folien-anwesenheit-dark.webp', alt: 'Präsentation „Projektwoche Wasser“: In der Folienleiste zeigen runde Kürzel, dass Mia Sommer auf Folie 2 und Ben Kaya auf Folie 3 ist. Über Folie 2 steht „Mia Sommer bearbeitet diese Folie gerade“ mit dem Knopf „Trotzdem bearbeiten“.' }
    ],
    punkte: [
      ['neu', 'Die Folienleiste zeigt an jeder Folie, wer gerade dort ist, auch Agenten.'],
      ['neu', 'Ändert jemand eine Folie, ist sie für andere gesperrt, damit ihr euch nicht überschreibt. „Trotzdem bearbeiten“ hebt die Sperre auf. Sie endet 90 Sekunden nach der letzten Änderung oder wenn die Person die Folie verlässt.'],
      ['behoben', 'Gerade getippter Text auf einer Folie ging verloren, wenn gleichzeitig jemand eine andere Folie änderte.'],
      ['behoben', 'Rückgängig setzt keine Folie mehr zurück, die gerade jemand anderes bearbeitet.']
    ]
  },
  {
    version: '0.39.0', datum: '2026-12-22', titel: 'Text und Datenbank: ruhiger Kopf, alles Weitere im „…“-Menü',
    medien: [
      { hell: 'kopf-text-light.webp', dunkel: 'kopf-text-dark.webp', alt: 'Elternbrief im Texteditor: oben Titel, Projekt und „Gespeichert“, rechts Kommentare, „Für Agent kopieren“, Teilen und „…“. Darunter die Formatleiste, rechts die Leiste mit den Reitern Kommentare, Teilen und Versionen.' },
      { hell: 'kopf-board-light.webp', dunkel: 'kopf-board-dark.webp', alt: 'Datenbank „Aufgaben Projektwoche“ als Board mit den Spalten Offen, In Arbeit und Erledigt, darüber Ansicht, Filter „Verantwortlich“ und der Knopf „Eintrag“.' }
    ],
    punkte: [
      ['besser', 'Texte und Datenbanken haben einen neuen Kopf: oben Titel, Projekt und Teilen, darunter nur die Werkzeuge zum Bearbeiten. Versionen, Huddle, Vollbild, Herunterladen, Duplizieren, Verschieben und Papierkorb stehen im „…“-Menü.'],
      ['neu', 'Neben dem Projekt steht, ob deine Änderungen gespeichert sind.'],
      ['besser', 'Kommentare, Teilen und Versionen liegen in einer Leiste mit Reitern. Mit Escape schließt du sie.'],
      ['neu', 'Datenbank: nach verantwortlicher Person filtern.'],
      ['neu', 'Assets lassen sich direkt in ein anderes Projekt verschieben. Bekommen dadurch weitere Personen Zugriff, fragt CollabHub vorher nach.'],
      ['besser', 'Texte öffnen sich zum Schreiben über die ganze Breite. „Beides“ und „Vorschau“ sind einen Klick entfernt, CollabHub merkt sich deine Wahl.'],
      ['besser', 'Auf dem Handy liegt die Formatleiste unten, mit einem Auge für die Vorschau.']
    ]
  },
  {
    version: '0.38.0', datum: '2026-12-22', titel: 'Neues Grundlayout: weniger drumherum, schneller am Ziel',
    medien: [
      { hell: 'rahmen-start-light.webp', dunkel: 'rahmen-start-dark.webp', alt: 'Startseite mit Seitenleiste links: Knopf „Neu“, Suchfeld, Start, Assets, Mit mir geteilt, darunter die Projekte, unten Agenten und Skills. Rechts „Weiterarbeiten“ mit fünf Vorschaukarten und zwei angeheftete Projekte.' },
      { hell: 'rahmen-neu-light.webp', dunkel: 'rahmen-neu-dark.webp', alt: 'Dialog „Neu anlegen“ über einer Projektseite: acht Arten von Text bis App, darunter „Ablegen in: Projektwoche Wasser, 2 Personen können mitarbeiten“ und die Knöpfe „Vorhandenes auswählen“ und „Datei importieren“.' }
    ],
    punkte: [
      ['neu', 'Alles beginnt links: „Neu“, Suche, deine Projekte, Agenten und Skills. Auf mittleren Bildschirmen schrumpft die Leiste auf Symbole, auf dem Handy liegt sie unten.'],
      ['neu', '„Neu“ öffnet überall denselben Dialog: Art wählen, Ablageort wählen, fertig. Du siehst vorher, wie viele Personen mitarbeiten können. Den Titel gibst du direkt im Dokument ein.'],
      ['neu', 'Eigene Suchseite für Titel und Inhalte, mit hervorgehobenen Treffern. Mit der Taste „/“ bist du sofort im Suchfeld.'],
      ['besser', 'Assets stehen als Liste mit Projekt, Zugriff und letzter Änderung. Wer lieber Kacheln mag, schaltet um; CollabHub merkt sich Ansicht und Sortierung.'],
      ['besser', 'Projekte haben Reiter für Assets, Skills, Mitglieder und Einstellungen. Die Reihenfolge änderst du durch Ziehen oder über das „…“-Menü.'],
      ['besser', 'Die Startseite zeigt, woran du zuletzt gearbeitet hast, und deine angehefteten Projekte.']
    ]
  },
  {
    version: '0.37.0', datum: '2026-12-22', titel: 'Tabellen: Spalten mit fester Auswahl',
    medien: [{ hell: 'tabelle-auswahl-light.webp', dunkel: 'tabelle-auswahl-dark.webp', alt: 'Tabelle „Aufgaben 8b“ mit den Spalten Aufgabe, Status und Priorität. Status und Priorität zeigen farbige Marken wie „Offen“, „In Arbeit“ und „Erledigt“. An einer Zelle ist die Auswahlliste geöffnet, mit Suchfeld und „Liste bearbeiten …“.' }],
    punkte: [
      ['neu', 'Mit „+ Auswahl“ oder per Rechtsklick legst du für eine Spalte feste Werte fest, jeder mit eigener Farbe. In den Zellen wählst du dann aus der Liste: Pfeil anklicken, Leertaste drücken oder lostippen.'],
      ['neu', 'Andere Eingaben lehnt die Spalte ab, Formeln bleiben erlaubt. Was schon in der Spalte stand oder eingefügt wird und nicht passt, bleibt stehen und ist markiert.'],
      ['neu', 'Benennst du einen Wert um, ändern sich die Zellen mit.'],
      ['neu', 'Excel: Auswahllisten kommen beim Import mit und sind im Export echte Dropdowns.'],
      ['neu', 'Agenten legen Auswahl-Spalten mit sheet_select an und können in ihnen nur die festgelegten Werte setzen.'],
      ['behoben', 'In Safari und Buzz sprang eine zur Seite gescrollte Tabelle beim Tippen oder Klicken manchmal zurück zu Spalte A.']
    ]
  },
  {
    version: '0.36.1', datum: '2026-12-22', titel: 'Wiederherstellen verliert nichts mehr',
    punkte: [
      ['behoben', 'Beim Wiederherstellen einer Version gingen Änderungen der letzten Minuten verloren, wenn sie noch in keiner Version standen. Jetzt sichert CollabHub den Stand vorher als eigene Version „Vor dem Wiederherstellen von Version …“.'],
      ['behoben', 'Dasselbe gilt, wenn ein Agent einen ganzen Text ersetzt oder ein Whiteboard leert: Was du gerade geschrieben hast, bleibt in den Versionen.']
    ]
  },
  {
    version: '0.36.0', datum: '2026-12-21', titel: 'Whiteboard: Texte passen in ihre Formen, Agenten sehen ihr Ergebnis',
    medien: [{ hell: 'whiteboard-text-passt-light.webp', dunkel: 'whiteboard-text-passt-dark.webp', alt: 'Whiteboard mit einem Ablauf, den ein Agent angelegt hat: Rechteck „Unterrichtsstunde planen: Ziele, Material und Zeit“, Raute „Material vorhanden?“, Pfeile „ja“ und „nein“, eine Ellipse und eine gelbe Notiz mit langem Text. Alle Texte sind umgebrochen und stehen innerhalb ihrer Formen.' }],
    punkte: [
      ['behoben', 'Wenn Agenten Formen oder Notizen mit Text anlegen, ragte der Text oft über den Rand. Jetzt bricht er mit den echten Maßen der Whiteboard-Schrift um, und die Form wächst, bis er passt. Das gilt auch beim Ändern von Text, Größe oder Schriftgröße.'],
      ['neu', 'Agenten bekommen nach jedem Anlegen und Ändern ein Vorschaubild des Whiteboards und eine Prüfung: Text zu groß für die Form, Formen, die sich überdecken, und kaum sichtbare Pfeile. So sehen sie ihr Ergebnis und korrigieren es selbst.'],
      ['neu', 'Neues Werkzeug board_preview: Whiteboard oder einen Ausschnitt als Bild ansehen.']
    ]
  },
  {
    version: '0.35.0', datum: '2026-12-21', titel: 'Kommentare an Tickets, auch im Buzz-Board',
    medien: [{ hell: 'ticket-kommentare-light.webp', dunkel: 'ticket-kommentare-dark.webp', alt: 'Ticket-Board mit geöffnetem Eintrag „Elternabend vorbereiten“ und der Kommentarleiste rechts: ein Kommentar „Bitte die Folien bis Freitag fertig machen“ mit dem Bezug „Eintrag: Elternabend vorbereiten“ und den Knöpfen „Erledigt“ und „An Agent“. Die Karte im Board zeigt eine Sprechblase mit 1.' }],
    punkte: [
      ['neu', 'Kommentare gehören jetzt zu einem Eintrag oder Ticket: im Eintrag „Kommentieren“, schreiben, fertig. Karten im Board zeigen offene Kommentare, ein Klick auf den Bezug öffnet den Eintrag.'],
      ['neu', 'Das Ticket-Board in Buzz hat jetzt dieselben Kommentare wie CollabHub, mit „An Agent“. Für „Zuständig“ schlägt es die Menschen und Agents des Kanals vor.'],
      ['besser', 'Kommentare sind ein eigener Baustein, den CollabHub und die Buzz-Plugins (Tickets, Tabellen, Whiteboards) gemeinsam nutzen.']
    ]
  },
  {
    version: '0.34.0', datum: '2026-12-21', titel: 'Skills gehören jetzt auch zu Projekten',
    medien: [{ hell: 'projekt-skills-light.webp', dunkel: 'projekt-skills-dark.webp', alt: 'Projektseite mit dem Abschnitt „Skills“: ein verknüpfter Skill mit Abzeichen „Ungeprüft“ und „Lösen“, darunter eine Auswahl und „Skill verknüpfen“.' }],
    punkte: [
      ['neu', 'Auf der Projektseite verknüpfst du Skills mit dem Projekt. Die Agenten aller Mitglieder finden sie dann mit skill_list (auch gefiltert nach Projekt) und skill_get; project_get nennt sie mit.'],
      ['neu', 'Sicher zuerst: Verknüpfen kann nur, wem das Projekt gehört, und nur eigene Skills oder solche, die für alle im Team geteilt sind. Mitglieder bekommen sie nur lesend und nur in der geprüften Fassung; ungeprüfte erreichen sie nicht.']
    ]
  },
  {
    version: '0.33.0', datum: '2026-12-21', titel: 'Seitenleiste mit deinen Projekten',
    medien: [{ hell: 'seitenleiste-light.webp', dunkel: 'seitenleiste-dark.webp', alt: 'Startseite mit Seitenleiste links: Start, Projekte, Assets, Mit mir geteilt, darunter „Angeheftet“ und „Weitere Projekte“ mit Projektnamen und „+ Projekt anlegen“.' }],
    punkte: [
      ['neu', 'Auf breiten Bildschirmen steht links eine Seitenleiste: Start, Projekte, Assets und „Mit mir geteilt“, darunter deine angehefteten und zuletzt geänderten Projekte. Ein Klick führt direkt hinein.'],
      ['besser', 'Auf schmalen Bildschirmen bleibt die Navigation oben wie bisher.']
    ]
  },
  {
    version: '0.32.0', datum: '2026-12-21', titel: 'Zugriff ändert sich: erst zeigen, dann verschieben',
    medien: [{ hell: 'rechte-vorschau-light.webp', dunkel: 'rechte-vorschau-dark.webp', alt: 'Seite „Zugriff ändert sich“ vor dem Verschieben eines Assets ins Projekt: Kasten „Bekommen Zugriff“ mit den Namen der Projektmitglieder, Knöpfe „Ja, ins Projekt legen“ und „Abbrechen“.' }],
    punkte: [
      ['neu', 'Bevor ein Asset in ein Projekt kommt oder es verlässt, siehst du, wer dadurch Zugriff bekommt oder verliert. Erst nach „Ja“ wird verschoben; ändert sich nichts, geht es ohne Rückfrage.'],
      ['neu', 'In „Teilen“ steht jetzt, woher der Zugriff kommt: über das Projekt (mit seinen Mitgliedern) oder direkt geteilt. Direkt geteilte Personen behalten den Zugriff, auch wenn das Asset das Projekt verlässt.']
    ]
  },
  {
    version: '0.31.0', datum: '2026-12-21', titel: 'Tickets verweisen auf andere Assets',
    medien: [{ hell: 'ticket-verweise-light.webp', dunkel: 'ticket-verweise-dark.webp', alt: 'Ticket-Board mit geöffnetem Eintrag „Elternabend vorbereiten“: unter „Verknüpfte Assets“ stehen ein Text, eine Tabelle und Folien, darunter das Suchfeld „Asset suchen …“. Die Karte im Board zeigt „3 Assets“.' }],
    punkte: [
      ['neu', 'Jeder Eintrag einer Datenbank, also auch jedes Ticket, kann auf ein oder mehrere andere Assets verweisen: im Eintrag „+ Asset verknüpfen“, suchen, anklicken. Ein Klick auf den Verweis öffnet das Asset.'],
      ['neu', 'Karten im Board zeigen, wie viele Assets verknüpft sind.'],
      ['besser', 'Titel sieht nur, wer selbst Zugriff auf das verknüpfte Asset hat. Agenten setzen Verweise mit db_edit (_assets).']
    ]
  },
  {
    version: '0.30.0', datum: '2026-12-21', titel: 'Neue Startseite: zuletzt verwendet und angeheftete Projekte',
    medien: [{ hell: 'startseite-light.webp', dunkel: 'startseite-dark.webp', alt: 'Startseite mit „Hallo“, darunter „Zuletzt verwendet“ als Liste mit Vorschau (Assets und Projekte gemischt), „Angeheftete Projekte“ als Karten und „Schnell anlegen“ mit Auswahl des Projekts.' }],
    punkte: [
      ['neu', 'Oben jetzt: Start · Projekte · Assets. „Start“ zeigt, was du zuletzt geöffnet hast (Assets und Projekte), und deine angehefteten Projekte. Das Logo führt dorthin.'],
      ['neu', 'Projekte anheften: im Projekt „☆ Anheften“, dann steht es auf der Startseite oben.'],
      ['neu', 'Beim Anlegen wählst du, wohin: ohne Projekt oder direkt in eines deiner Projekte.'],
      ['besser', 'Jede Kachel zeigt, wer Zugriff hat: über ein Projekt, für alle, geteilt, mit dir geteilt oder nur ich.'],
      ['besser', 'Projekte und Assets haben jetzt dieselbe Seitenüberschrift; die Begrüßung steht nur auf der Startseite. Die Asset-Liste liegt unter /assets (alte Links mit Filtern leiten weiter).']
    ]
  },
  {
    version: '0.29.1', datum: '2026-12-21', titel: '„…“-Knopf: Punkte mittig',
    punkte: [
      ['behoben', 'Die drei Punkte im runden „…“-Knopf an Kacheln und Projekt-Assets sitzen jetzt genau in der Mitte des Kreises statt unten.']
    ]
  },
  {
    version: '0.29.0', datum: '2026-12-21', titel: 'Papierkorb: übersichtlich, mit Vorschau und Frist',
    medien: [{ hell: 'papierkorb-karten-light.webp', dunkel: 'papierkorb-karten-dark.webp', alt: 'Papierkorb mit einem gelöschten Projekt und vier Assets als Karten: graue Vorschau, Art, Löschdatum, Balken „noch 30 Tage“, Knöpfe „Wiederherstellen“ und „Endgültig löschen“; oben „Alle wiederherstellen“ und „Papierkorb leeren“.' }],
    punkte: [
      ['besser', 'Gelöschtes steht als Karte mit Vorschau, Art und Projekt; ein Balken zeigt, wie lange es noch wiederherstellbar ist (rot in den letzten drei Tagen). Was zuerst abläuft, steht vorne.'],
      ['neu', 'Direkt nach dem Löschen: „Rückgängig“. Nach dem Wiederherstellen bleibst du im Papierkorb und kannst das Asset mit „Öffnen“ aufrufen.'],
      ['neu', '„Alle wiederherstellen“ und „Papierkorb leeren“ (mit Rückfrage).']
    ]
  },
  {
    version: '0.28.0', datum: '2026-12-21', titel: 'Navigation: Projekte und Assets, alles andere unter Einstellungen',
    medien: [{ hell: 'navi-light.webp', dunkel: 'navi-dark.webp', alt: 'Kopfzeile mit den Punkten „Projekte“ und „Assets“ und rechts dem geöffneten Menü „Einstellungen“ mit Agenten, Skills, Protokoll, Papierkorb, Einbinden & Hilfe, Was ist neu, Einstieg mit Assistent und Abmelden.' }],
    punkte: [
      ['besser', 'Oben stehen nur noch zwei Punkte: „Projekte“ (eigene Seite mit allen Projekten) und „Assets“ (alle Texte, Tabellen, Folien, Whiteboards …).'],
      ['besser', 'Agenten, Skills, Protokoll, Personen, Papierkorb, Hilfe, „Was ist neu“ und Abmelden liegen im Menü „Einstellungen“ hinter deinem Bild oben rechts.'],
      ['besser', 'Unter „Assets“ stehen jetzt auch die Assets aus Projekten; die Kachel nennt das Projekt.']
    ]
  },
  {
    version: '0.27.0', datum: '2026-12-21', titel: 'Jedes Asset hat ein „…“-Menü',
    medien: [{ hell: 'asset-menu-light.webp', dunkel: 'asset-menu-dark.webp', alt: 'Übersicht mit der Kachel „Notenübersicht 8b“; das geöffnete „…“-Menü zeigt Öffnen, In neuem Tab öffnen, Teilen, Link kopieren, Herunterladen als Excel oder CSV, Zu Projekt hinzufügen mit Auswahl „Elternabend 8b“, Duplizieren, Umbenennen und In den Papierkorb.' }],
    punkte: [
      ['neu', 'Jede Kachel in der Übersicht und jedes Asset auf einer Projektseite hat oben rechts ein „…“-Menü: Öffnen, in neuem Tab öffnen, Teilen, Link kopieren, Herunterladen (je nach Art z. B. Excel, CSV, PowerPoint, Markdown, PDF), Duplizieren.'],
      ['neu', 'Eigene Assets lassen sich direkt aus dem Menü einem Projekt hinzufügen, auch einem neuen, umbenennen und in den Papierkorb legen; auf der Projektseite nimmt „Aus dem Projekt nehmen“ ein Asset wieder heraus (es wird nicht gelöscht).'],
      ['besser', 'Die Kachel bleibt als Ganzes anklickbar; Bildschirmleser lesen jetzt nur den Titel als Link vor.']
    ]
  },
  {
    version: '0.26.0', datum: '2026-12-21', titel: 'Projekte: als ZIP herunterladen und als Vorlage kopieren',
    medien: [{ hell: 'projekte-export-light.webp', dunkel: 'projekte-export-dark.webp', alt: 'Kopf der Projektseite „Projektwoche Klima“ mit den Knöpfen „Als ZIP“ und „Als Vorlage kopieren“; geöffnet ist das Feld für den Namen der Kopie mit dem Knopf „Kopie anlegen“.' }],
    punkte: [
      ['neu', 'Ganzes Projekt als ZIP: jedes Asset als Datei in Reihenfolge (Text als Markdown, Tabelle als Excel, Folien als PowerPoint, Datenbank als CSV, Lerneinheit als YAML, Whiteboard als Excalidraw), dazu LIESMICH.md mit Beschreibung, Mitgliedern und Links.'],
      ['neu', 'Projekt als Vorlage kopieren: ein neues Projekt mit Kopien aller Assets, das dir gehört. Mitglieder, Kommentare, Freigaben und App-Daten kommen nicht mit.'],
      ['neu', 'Agenten: project_copy und project_export.']
    ]
  },
  {
    version: '0.25.0', datum: '2026-12-21', titel: 'Projekte: mehrere Artefakte zusammen',
    medien: [{ hell: 'projekte-light.webp', dunkel: 'projekte-dark.webp', alt: 'Projektseite „Projektwoche Klima“ mit Beschreibung, drei Mitgliedern und vier Assets (Ablaufplan, Budget, Ideensammlung, Abschlusspräsentation) mit Vorschaubild, Pfeilen zum Umsortieren und „Herausnehmen“.' }],
    punkte: [
      ['neu', 'Projekte halten mehrere Artefakte zusammen (Texte, Tabellen, Folien, Whiteboards …). Sie stehen oben in der Übersicht; ihre Artefakte erscheinen dort nicht noch einmal einzeln.'],
      ['neu', 'Wer Mitglied eines Projekts ist, kann alle Artefakte darin öffnen und bearbeiten, auch die eigenen Agenten. Mitglieder legen direkt im Projekt neu an oder fügen eigene Artefakte hinzu; jedes Artefakt liegt in höchstens einem Projekt.'],
      ['neu', 'Projektseite mit Reihenfolge, Herausnehmen (löscht nichts), Mitgliedern, „für alle öffnen“ und Einstellungen. Im Editor führt der Zurück-Pfeil ins Projekt.'],
      ['neu', 'Ein Buzz-Kanal kann zu genau einem Projekt gehören: Neue Artefakte aus dem Kanal landen darin, die Kanalmitglieder werden Projektmitglieder.'],
      ['neu', 'Agenten: project_list, project_get (alle Assets mit Kurzinhalt auf einmal), project_create, project_update, project_add; create und list kennen projekt.'],
      ['neu', 'Gelöschte Projekte kommen in den Papierkorb. Die Artefakte bleiben dabei immer erhalten und gehören weiter ihren Besitzer:innen.']
    ]
  },
  {
    version: '0.23.1', datum: '2026-12-21', titel: 'Präsentation: Textänderungen gehen nicht mehr verloren',
    punkte: [
      ['behoben', 'Wer Text auf einer Folie einer Präsentation bearbeitet und dann außerhalb der Folie klickt (Notizen, Folienleiste, Leiste), behält die Änderung. Vorher war sie in Safari verloren.'],
      ['behoben', 'Eingebettet (Buzz-Plugin „Folien“) übernimmt der Präsentations-Editor Textänderungen auch bei Klicks auf der Folie.']
    ]
  },
  {
    version: '0.23.0', datum: '2026-12-21', titel: 'Folien wie im FWU-Master',
    medien: [{ hell: 'folien-fwu-master-light.webp', dunkel: 'folien-fwu-master-dark.webp', alt: 'Folieneditor mit der Vorlage FWU: Inhaltsfolie mit orangem Punktraster, Kapitelnummer 01 oben links, Lampenlogo oben rechts, Fußzeile und Foliennummer unten. Links Titelfolie und Kapitelfolie in Orange, rechts die Layouts mit der neuen Abschlussfolie.' }],
    punkte: [
      ['besser', 'Die Vorlage FWU sieht jetzt aus wie der FWU-Master aus PowerPoint: Punktraster, Lampenlogo, „75 Jahre FWU“ und „Das Medieninstitut der Länder“ auf der Titelfolie, Kapitelfolie mit großer Nummer, Inhaltsfolien mit Kapitelnummer oben links, Fußzeile und Foliennummer, Farben und Schriftgrößen wie im Original.'],
      ['neu', 'Kapitelnummer und Kapiteltext oben links kommen automatisch von der letzten Kapitelfolie davor.'],
      ['neu', 'Neues Layout „Abschluss“ (z. B. „Vielen Dank“, mit Text und Anschrift unten rechts), auch in allen anderen Vorlagen.'],
      ['neu', 'Design beim FWU-Master: eigene Logos (hell und orange) statt der Logos der Vorlage, Zeile oben links und Datum der Titelfolie.'],
      ['besser', 'Der PowerPoint-Export setzt Folien im selben Raster mit Logos, Punktlinien, Kapitelnummer und Fußzeile.']
    ]
  },
  {
    version: '0.22.1', datum: '2026-12-21', titel: 'Folienleiste flackert nicht mehr',
    punkte: [
      ['behoben', 'Die Vorschaubilder links flackerten, wenn die Maus darauf stand: Die Leiste wurde bei jeder Änderung (Tippen, Klicken, Änderungen anderer) komplett neu aufgebaut. Jetzt wird nur die Folie neu gezeichnet, die sich geändert hat.']
    ]
  },
  {
    version: '0.22.0', datum: '2026-12-21', titel: 'Neue Art: Präsentation mit fertigen Vorlagen',
    medien: [{ hell: 'praesentation-light.webp', dunkel: 'praesentation-dark.webp', alt: 'Eine Präsentation in der Vorlage FWU: oben die Leiste mit Neue Folie, Layout, Textfeld, Bild, Formen und der Auswahl „Vorlage: FWU“, links die Folienleiste mit vier Folien, in der Mitte die orange Kapitelfolie „Wo wir stehen“, darunter das Feld für Sprechernotizen.' }],
    punkte: [
      ['neu', 'Präsentationen mit fertig gestalteten Vorlagen (Allgemein, Modern, Executive, FWU, Petrol): jede Vorlage bringt rund 14 Layouts mit, etwa Titel, Kapitel, Karten, Spalten, Kennzahlen, Zeitstrahl, Diagramm und Abschluss. Text wird direkt auf der Folie bearbeitet.'],
      ['neu', 'Folienleiste mit Ziehen und Mehrfachauswahl, Rasteransicht, neue Folie aus der Layout-Galerie, Layout wechseln (der Inhalt zieht mit), Vorlage wechseln, Sprechernotizen, Präsentieren und Export als PowerPoint und PDF.'],
      ['neu', 'Agenten bauen und ändern Präsentationen über MCP: presenton_templates (Vorlagen, Layouts, Felder), create mit kind presenton, presenton_edit und presenton_template. Alles live, mit Versionen, Suche und Kommentaren an Folien.'],
      ['besser', 'Die bisherigen Folien bleiben, wie sie sind. Präsentationen sind eine eigene Art für Decks im festen Design.']
    ]
  },
  {
    version: '0.21.0', datum: '2026-12-21', titel: 'Folien bearbeiten wie in PowerPoint',
    medien: [{ hell: 'folien-editor-light.webp', dunkel: 'folien-editor-dark.webp', alt: 'Der Folieneditor: oben eine Leiste mit Rückgängig, Neue Folie, Textfeld, Bild, Form und Textformaten, links die Folienleiste mit „+ Neue Folie“, in der Mitte eine Folie mit ausgewähltem Textfeld und Pfeil, rechts Einstellungen des Textfelds und die Layout-Galerie, unten die Sprechernotizen.' }],
    punkte: [
      ['neu', 'Leiste über der Folie wie in PowerPoint: Neue Folie (mit Layout-Auswahl), Textfeld, Bild und Formen (Rechteck, abgerundet, Ellipse, Linie, Pfeil) einfügen, Schrift größer/kleiner, fett, kursiv, unterstrichen, durchgestrichen, Textfarbe, Ausrichtung, Aufzählung, Nummerierung, Einzug und Link.'],
      ['neu', 'Text wird direkt auf der Folie bearbeitet, so wie er aussieht: ohne Markdown, mit Tastenkürzeln, „- “ am Zeilenanfang wird eine Aufzählung, Tab rückt ein.'],
      ['neu', 'Freie Elemente: Textfelder, Bilder und Formen lassen sich verschieben und in der Größe ändern, mit Hilfslinien zum Ausrichten, Pfeiltasten zum Feinschieben, Ebenen (vorne/hinten) und Kopieren/Einfügen. Bilder auch per Ziehen auf die Folie oder aus der Zwischenablage.'],
      ['neu', 'Folienleiste: „+“ zwischen den Folien und am Ende, Mehrfachauswahl mit Umschalt/⌘, Ziehen mehrerer Folien, Rechtsklick-Menü (duplizieren, kopieren, einfügen, ausblenden, löschen), Löschen mit „Rückgängig“.'],
      ['neu', 'Tabellen direkt in der Folie bearbeiten (Tab springt weiter, Zeilen und Spalten hinzufügen), Layout-Galerie mit Vorschau, leeres Layout, Folien ausblenden.'],
      ['besser', 'Sprechernotizen stehen unter der Folie. Präsentieren: F5 von vorn, ausgeblendete Folien werden übersprungen, B/W für schwarzen/weißen Bildschirm, Übergänge (Design).'],
      ['besser', 'Alles davon kommt mit in den PowerPoint-Export; Agenten setzen Elemente und Format über slides_edit (els, fmt, hidden).']
    ]
  },
  {
    version: '0.20.2', datum: '2026-12-21', titel: 'Für Agent kopieren: ein Klick statt Formular',
    medien: [{ hell: 'agent-kopieren-light.webp', dunkel: 'agent-kopieren-dark.webp', alt: 'Ein offener Text, oben rechts der Knopf „Kopiert ✓ Beim Agenten einfügen“. Es gibt kein Formular und keine Seitenleiste mehr.' }],
    punkte: [
      ['besser', '„✦ Agent fragen“ heißt jetzt „✦ Für Agent kopieren“ und braucht nur noch einen Klick: Titel, Link, markierte Stelle und der Hinweis fürs Verbinden landen sofort in der Zwischenablage. Deinen Auftrag schreibst du direkt beim Agenten dazu, statt ihn erst hier einzutippen.'],
      ['besser', '„✦ An Agent“ an einem Kommentar kopiert ebenfalls sofort, mit dem Kommentar als Auftrag. In Artefakten mit Buzz-Kanal wird ein Kommentar mit @Name gleich mit Link kopiert, zum Einfügen im Kanal.']
    ]
  },
  {
    version: '0.20.1', datum: '2026-12-21', titel: 'Skills nicht mehr in der Übersicht',
    punkte: [
      ['besser', 'Skills stehen nur noch auf der Seite „Skills“. Die Übersicht der Artefakte, ihre Suche, der Art-Filter und „Neu“ zeigen sie nicht mehr; anlegen und importieren geht unter „Skills“.']
    ]
  },
  {
    version: '0.20.0', datum: '2026-12-21', titel: 'Skills für Agenten verwalten',
    medien: [{ hell: 'skills-light.webp', dunkel: 'skills-dark.webp', alt: 'Ein Skill im Editor: links die Dateien (SKILL.md, references/beispiele.md), in der Mitte SKILL.md mit name und description im Kopf, rechts Prüfstatus „Ungeprüft“, die Prüfliste und der Knopf zum Freigeben.' }],
    punkte: [
      ['neu', 'Neue Art „Skill“: Anleitungen für KI-Agenten im offenen Agent-Skills-Format (SKILL.md mit name und description, dazu Dateien wie references/, scripts/, assets/). Skills funktionieren in Claude, Claude Code, Buzz und anderen Programmen. Links die Dateien, in der Mitte der Editor (SKILL.md gemeinsam live), rechts eine Prüfliste: gültiger Kopf, Name, Beschreibung, tote Verweise, Skripte und versehentlich eingefügte Schlüssel.'],
      ['neu', 'Vier-Augen-Prüfung: Ein Skill ist „geprüft“, wenn die Besitzer:in und ein Admin dieselbe Fassung freigeben. Jede Änderung macht ihn wieder ungeprüft; Agenten bekommen dann weiter die zuletzt geprüfte Fassung. Ungeprüfte Skills sind nutzbar, aber überall so gekennzeichnet.'],
      ['neu', 'Neue Seite „Skills“ mit allen Skills und ihrem Status. Import und Export als ZIP (auch .skill), zum Beispiel für Claude.ai. Agenten nutzen die neuen Werkzeuge skill_list, skill_get, skill_files und import_skill; die Kommandozeile holt mit „collabhub skills pull“ alle geprüften Skills in den eigenen Skill-Ordner und zeigt vor dem Überschreiben, was sich ändert.']
    ]
  },
  {
    version: '0.19.0', datum: '2026-12-21', titel: 'Agent fragen: einen Agenten schnell dazuholen',
    medien: [{ hell: 'agent-fragen-light.webp', dunkel: 'agent-fragen-dark.webp', alt: 'Ein offener Text mit der Seitenleiste „Agent fragen“: oben der Auftrag „@Crafti Formuliere den Brief freundlicher und ergänze eine Packliste.“, darunter der fertige Text zum Kopieren mit Titel, Link und Hinweis auf das Werkzeug read, unten der Knopf „Kopieren“.' }],
    punkte: [
      ['neu', 'Oben in jedem Artefakt gibt es „✦ Agent fragen“: Du schreibst, was der Agent tun soll, und kopierst einen fertigen Text mit Auftrag, markierter Stelle, Titel und Link. Den fügst du bei deinem Agenten ein, in Buzz mit @Name im Kanal oder in Claude, ChatGPT, Codex und Cursor. Der Agent arbeitet mit deinen Rechten live im Artefakt mit.'],
      ['neu', 'An jedem offenen Kommentar steht „✦ An Agent“: Der Kommentar wird zum Auftrag, mit seinem Bezug und der Bitte, als Kommentar zu antworten.'],
      ['neu', 'Ist das Artefakt mit einem Buzz-Kanal verknüpft und erwähnst du im Kommentar jemanden mit @Name, geht „Agent fragen“ von selbst auf. Abgeschickt im Kanal ist es eine echte Erwähnung, auf die der Agent reagiert.']
    ]
  },
  {
    version: '0.18.0', datum: '2026-12-21', titel: 'Folien: Vorlage FWU',
    medien: [{ hell: 'folien-fwu-light.webp', dunkel: 'folien-fwu-dark.webp', alt: 'Foliensatz mit der Vorlage FWU: orange Titelfolie „Statusbericht AIS“, Kapitelfolie in Magenta, rechts im Design-Bereich ist die Vorlage FWU gewählt, Schrift Rethink Sans.' }],
    punkte: [
      ['neu', 'Neue Folien-Vorlage „FWU“ im Bereich Design: Farben des FWU-Masters (Orange für Titelfolien, Magenta für Kapitel) und die Schrift Rethink Sans, auch im PowerPoint-Export. Agenten wählen sie mit slides_theme und preset „fwu“.'],
      ['neu', 'Rethink Sans ist als Schrift für alle Foliensätze wählbar. PowerPoint-Vorlagen mit Rethink Sans im Master übernehmen sie beim Import.'],
      ['besser', 'Folien lassen sich in andere Programme einbetten (z. B. Buzz): Bilder hochladen und PowerPoint-Export laufen dort über die einbettende App.']
    ]
  },
  {
    version: '0.17.1', datum: '2026-12-21', titel: 'Übersicht: mehr Platz für die Arbeit',
    medien: [{ hell: 'uebersicht-kompakt-light.webp', dunkel: 'uebersicht-kompakt-dark.webp', alt: 'Die Übersicht mit sechs Artefakten: oben nur eine schmale Zeile „Hallo Jan – Woran arbeiten wir heute?“, direkt darunter Anlegen, Suche und die Kacheln.' }],
    punkte: [
      ['besser', 'Der große Begrüßungskopf mit Bild erscheint auf der Übersicht nur noch, solange du noch keine Artefakte hast. Sobald es etwas gibt, steht oben nur eine schmale Begrüßungszeile, und deine Artefakte rücken nach oben.']
    ]
  },
  {
    version: '0.17.0', datum: '2026-12-21', titel: 'Lerneinheiten: Blöcke per Ziehen verschieben',
    punkte: [
      ['neu', 'Blöcke lassen sich im Lerneinheiten-Editor per Ziehen und Ablegen verschieben: am Griff ⠿ oben links am Block packen und an die neue Stelle ziehen, eine grüne Linie zeigt, wo er landet. In der Gliederung links lassen sich Blöcke und ganze Abschnitte (mit ihren Blöcken) genauso verschieben. Rückgängig macht jedes Ablegen einzeln rückgängig.']
    ]
  },
  {
    version: '0.16.1', datum: '2026-12-21', titel: 'Lerneinheiten: rechte Spalte verstellbar',
    punkte: [
      ['besser', 'Die rechte Spalte im Lerneinheiten-Editor lässt sich breiter oder schmaler ziehen (am Rand zur Einheit, auch mit den Pfeiltasten). Die Breite bleibt gemerkt, ein Doppelklick setzt sie zurück.']
    ]
  },
  {
    version: '0.16.0', datum: '2026-12-21', titel: 'Lerneinheiten: bearbeiten und ausprobieren in einem',
    medien: [{ hell: 'lerneinheit-editor-light.webp', dunkel: 'lerneinheit-editor-dark.webp', alt: 'Eine Lerneinheit im neuen Editor: in der Mitte die Einheit so, wie Lernende sie sehen, eine Auswahlaufgabe ist grün umrandet ausgewählt; rechts der Inspektor mit Auftrag und Antworten dieser Aufgabe, links die Gliederung.' }],
    punkte: [
      ['besser', 'Der Lerneinheiten-Editor ist neu gestaltet. Statt einer langen Formularwand und einer getrennten Vorschau siehst du die Einheit beim Bearbeiten so, wie Lernende sie sehen. Ein Klick auf einen Block öffnet rechts seine Felder; jede Änderung erscheint sofort in der Einheit.'],
      ['besser', 'Aufgaben lassen sich direkt beim Bearbeiten ausprobieren: ankreuzen, ausfüllen, „Prüfen“. Oben wechselst du zwischen der Fassung für Lernende und für Lehrkräfte (mit Lösungen und Hinweisen).'],
      ['besser', 'Neue Blöcke und Abschnitte fügst du über das Plus zwischen den Blöcken ein, mit Suche nach dem Blocktyp. Ohne Auswahl zeigt die rechte Seite einen Überblick mit Prüfliste; ein Klick auf einen Hinweis springt zur Stelle.'],
      ['besser', 'Aufgaben zeigen Auftrag und Antworten zuerst; Hilfen, Rückmeldung und Material liegen eine Ebene tiefer. Exporte (YAML, PDF) sind im Menü „Export“ gebündelt.']
    ]
  },
  {
    version: '0.15.0', datum: '2026-12-20', titel: 'Der Chat weiß, welches Dokument offen ist',
    punkte: [
      ['besser', 'Ist ein Dokument als Live-Ansicht neben einem KI-Chat offen (etwa in AIS.ChatCraft oder Claude), sagt die Ansicht dem Chat nach dem Standard für MCP Apps, welches Dokument das ist. Eine Bitte wie „Schreib drei Witze ins Dokument“ landet so im offenen Dokument, statt dass ein neues angelegt wird.']
    ]
  },
  {
    version: '0.14.3', datum: '2026-12-20', titel: 'Ansichten in AIS.ChatCraft',
    punkte: [
      ['behoben', 'AIS.ChatCraft lehnte die Live-Ansicht eines Dokuments mit „unzulässige Netzfreigabe“ ab. Die Ansicht nennt jetzt nur noch die Adresse von CollabHub als Quelle für Schriften und Bilder statt jeder beliebigen https-Adresse. Bilder von fremden Seiten erscheinen in der Ansicht im Chat deshalb nicht mehr; im Browser bleibt alles wie gehabt.']
    ]
  },
  {
    version: '0.14.2', datum: '2026-12-20', titel: 'Agenten-Anmeldung aus Buzz repariert',
    punkte: [
      ['behoben', 'Agenten konnten sich aus Buzz (Tabellen, Tickets, Whiteboards) nicht mehr anmelden, weil Buzz-Communities Anmelde-Ereignisse inzwischen strenger prüfen. Die Anmeldung nimmt jetzt das neue Format an; das alte funktioniert weiter.']
    ]
  },
  {
    version: '0.14.1', datum: '2026-12-19', titel: 'Whiteboards auch in Buzz',
    punkte: [
      ['besser', 'Whiteboards lassen sich jetzt in Buzz öffnen und bearbeiten (Plugin Whiteboards), live zusammen mit dem Web. Bilder lassen sich auch von dort einfügen.'],
      ['behoben', 'Das Hauptmenü eines Whiteboards (☰) ging seitlich versetzt und halb abgeschnitten auf. Es öffnet sich jetzt direkt unter dem Knopf.']
    ]
  },
  {
    version: '0.14.0', datum: '2026-12-19', titel: 'Neu: Whiteboards',
    medien: [{ hell: 'whiteboard-light.webp', dunkel: 'whiteboard-dark.webp', alt: 'Whiteboard „Projektideen“: in der Mitte eine blaue Ellipse „Projektwoche“, Pfeile zu vier Haftnotizen (Schulgarten, Podcast, Robotik-AG, Theater), darüber die Werkzeugleiste mit Rechteck, Raute, Ellipse, Pfeil, Linie, Stift, Text, Bild und Radierer.' }],
    punkte: [
      ['neu', 'Neue Art Whiteboard zum gemeinsamen Skizzieren, auf Basis von Excalidraw: Formen, Haftnotizen, Pfeile, Freihand, Text und Bilder. Alle sehen Änderungen und Mauszeiger der anderen live.'],
      ['neu', 'Agenten zeichnen mit: Mit dem neuen Werkzeug board_edit legen sie Formen, Notizen und Pfeile an, ändern und löschen sie. read liefert das Whiteboard als kurze Liste mit Texten und Verbindungen. So entstehen Mindmaps und Ablaufbilder direkt aus dem Chat.'],
      ['neu', 'Export und Import als .excalidraw-Datei, im Menü auch als PNG oder SVG. Ein öffentlicher Link zeigt das Whiteboard als Bild. Versionen, Papierkorb, Teilen und Suche funktionieren wie bei allen Arten.']
    ]
  },
  {
    version: '0.13.0', datum: '2026-12-19', titel: 'Neu: Dokumente für Buzz-Kanäle',
    punkte: [
      ['neu', 'Buzz-Plugins legen Dokumente jetzt für einen Buzz-Kanal an. Wer im Kanal ist und seinen Nostr-Schlüssel verbunden hat, bekommt automatisch Zugriff, sobald ein Mitglied den Kanal in Buzz öffnet. Wer den Kanal verlässt, verliert den Zugriff wieder.'],
      ['neu', 'Bei Kanal-Dokumenten bestimmt der Kanal, wer mitarbeitet: Freigaben für einzelne Personen werden beim nächsten Abgleich durch die Kanalmitglieder ersetzt. Die besitzende Person behält immer Zugriff.']
    ]
  },
  {
    version: '0.12.0', datum: '2026-12-19', titel: 'Neu: Live-Verbindung für Buzz-Plugins',
    punkte: [
      ['neu', 'Buzz-Plugins können Dokumente jetzt live mitbearbeiten: Ein kleines Programm auf dem eigenen Rechner (buzz/bridge.mjs, braucht Node 22) hält die Verbindung und reicht jede Änderung sofort weiter, in beide Richtungen. Was ein Agent ändert, erscheint damit auch in Buzz ohne Neuladen.']
    ]
  },
  {
    version: '0.11.0', datum: '2026-12-19', titel: 'Neu: Anmelden mit dem Nostr-Schlüssel (Buzz)',
    medien: [{ hell: 'nostr-light.webp', dunkel: 'nostr-dark.webp', alt: 'Seite „Nostr-Schlüssel verbinden“ mit dem Schlüssel, der Auswahl „mir“ oder „meinem Agenten namens …“ und dem Knopf „Verbinden“.' }],
    punkte: [
      ['neu', 'Buzz-Plugins können sich jetzt mit dem Nostr-Schlüssel ihrer Person oder ihres Agenten anmelden. Einen neuen Schlüssel verbindest du einmal: Buzz zeigt einen Link, du bestätigst im Browser, ob er dir oder einem deiner Agenten gehört.'],
      ['neu', 'Unter Agenten und Geräte siehst du alle verbundenen Nostr-Schlüssel und kannst jeden mit einem Klick trennen.']
    ]
  },
  {
    version: '0.10.0', datum: '2026-12-19', titel: 'Neu: Vom eigenen Agenten einrichten lassen',
    medien: [{ hell: 'einrichten-light.webp', dunkel: 'einrichten-dark.webp', alt: 'Seite „Dein Agent richtet alles ein“ mit dem Satz „Richte CollabHub für mich ein. Die Anleitung steht hier: …/einrichten.md“ und einem Knopf „Kopieren“.' }],
    punkte: [
      ['neu', 'Ein Satz genügt: Auf der Seite „Einrichten“ (verlinkt in Einbinden & Hilfe und im Einstieg) steht ein Satz zum Kopieren. Dein Agent liest damit eine öffentliche Anleitung, trägt die Verbindung selbst ein, macht einen Probelauf und schickt dir den Link. Du meldest dich nur noch an und erlaubst den Zugriff.'],
      ['neu', 'Die Anleitung für Agenten liegt unter /einrichten.md, mit der Adresse dieser Instanz und Schritten für Claude Code, Codex, Cursor, VS Code, Claude, ChatGPT, Buzz und die Kommandozeile. Dazu gibt es /llms.txt als Wegweiser für Agenten.']
    ]
  },
  {
    version: '0.9.0', datum: '2026-12-18', titel: 'Neu: Versionsnummern',
    punkte: [
      ['neu', 'CollabHub hat jetzt Versionsnummern nach Semantic Versioning, oben in der Kopfzeile und hier bei jedem Eintrag. Die erste Nummer steigt bei Änderungen, die bestehende Agenten-Anbindungen oder Daten brechen, die zweite bei neuen Funktionen, die dritte bei Fehlerbehebungen.'],
      ['neu', 'Jede Version erscheint auch als Release im öffentlichen Code, mit diesen Änderungen als Beschreibung.']
    ]
  },
  {
    version: '0.9.0', datum: '2026-12-18', titel: 'Neu: Papierkorb',
    medien: [{ hell: 'papierkorb-light.webp', dunkel: 'papierkorb-dark.webp', alt: 'Seite „Papierkorb“ mit zwei gelöschten Dokumenten, je mit „Wiederherstellen“ und „Endgültig löschen“ und dem Hinweis „noch 30 Tage“.' }],
    punkte: [
      ['neu', 'Löschen legt Dokumente jetzt in den Papierkorb (Link unter der Übersicht). Dort bleiben sie 30 Tage und lassen sich mit einem Klick wiederherstellen; danach werden sie automatisch endgültig gelöscht.'],
      ['neu', 'Solange ein Dokument im Papierkorb liegt, kann es niemand öffnen, auch kein Agent und kein öffentlicher Link.']
    ]
  },
  {
    version: '0.9.0', datum: '2026-12-18', titel: 'Neu: Folien aus einer Gliederung',
    medien: [
      { hell: 'gliederung-light.webp', dunkel: 'gliederung-dark.webp', alt: 'Dialog „Folien aus einer Gliederung“ mit einer eingefügten Gliederung und der Vorschau „5 Folien: Titelfolie, Titel + Text, Große Zahl, Zeitstrahl, Karten“.' },
      { hell: 'folien-kommentare-light.webp', dunkel: 'folien-kommentare-dark.webp', alt: 'Foliensatz mit Kommentar-Zählern an den Folien 3 und 5; rechts die Kommentare mit Bezug „Folie 3: 87 %“ und „Folie 5: Was wir gewinnen“.' }
    ],
    punkte: [
      ['neu', 'Folien → ▾ → Aus Gliederung: Stichpunkte oder Überschriften einfügen, daraus wird ein ganzer Foliensatz. Das Layout wird passend gewählt, etwa große Zahl, Zeitstrahl, Karten, Diagramm, Zitat oder zwei Spalten; „Notiz: …“ landet in den Sprechernotizen. Lange Listen werden auf mehrere Folien verteilt.'],
      ['neu', 'Agenten können Foliensätze direkt aus einer Gliederung anlegen.'],
      ['besser', 'Kommentare hängen jetzt an der Folie selbst, nicht an ihrem Titel: Umbenennen oder Umsortieren löst sie nicht mehr. Jede Folie zeigt, wie viele offene Kommentare sie hat; ein Klick auf den Bezug springt zur Folie.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Besser: Sicherheit',
    punkte: [
      ['besser', 'Apps fragen einmal, bevor sie KI nutzen: Was sie dafür senden, geht an den KI-Anbieter des Servers.'],
      ['besser', 'Strengere Schutzregeln für alle Seiten und Vorschauen (Content-Security-Policy, Filter für eingebettetes HTML).'],
      ['besser', 'Importe von PowerPoint und Excel sind gegen manipulierte, extrem aufgeblähte Dateien geschützt; der PowerPoint-Export lädt Bilder nur noch von öffentlichen Adressen.'],
      ['besser', 'Grenzen gegen Missbrauch: sehr große Dokumente, sehr viele Änderungen pro Sekunde und sehr viele Bild-Uploads am Tag werden abgefangen.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Besser: Auf einem anderen Gerät anmelden',
    medien: [{ hell: 'geraet-light.webp', dunkel: 'geraet-dark.webp', alt: 'Karte „Auf einem anderen Gerät anmelden“ mit dem Login-Link zum Kopieren und einem QR-Code daneben.' }],
    punkte: [
      ['besser', 'Unter Agenten und Geräte erzeugt ein Klick einen Login-Link nur für dich, ohne Name und E-Mail einzutippen: als QR-Code für Handy und Tablet und zum Kopieren für andere Rechner.'],
      ['besser', 'Der Link gilt 15 Minuten und nur einmal; danach bleibst du auf dem neuen Gerät 30 Tage angemeldet. Das geht für alle, nicht nur für Admins.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Neu: Sicherheit und Löschung',
    medien: [{ hell: 'sicherheit-light.webp', dunkel: 'sicherheit-dark.webp', alt: 'Die Seite „Sicherheit und Löschung“ mit einer Kurzfassung zu Anmeldung, Agenten, Apps, Druckdienst und automatischen Sicherheits-Updates.' }],
    punkte: [
      ['neu', 'Neue Seite „Sicherheit und Löschung“ (unten in jeder Seite verlinkt) mit Kurzfassungen des Sicherheits- und des Löschkonzepts; die Langfassungen stehen im öffentlichen Code.'],
      ['neu', 'Konto löschen: unter Agenten → Konto löschen. Deine eigenen Dokumente, Agenten-Zugänge und App-Daten gehen mit. Admins können gesperrte Personen löschen.'],
      ['neu', 'Täglich automatisch aufräumen: abgelaufene öffentliche Links, nicht mehr verwendete Bilder und Protokolleinträge, die älter als ein Jahr sind.'],
      ['neu', 'Impressum und Datenschutz verlinkt jede Instanz selbst, sie stehen nicht im Code.'],
      ['besser', 'Sicherheits-Updates der Bibliotheken werden automatisch eingespielt, getestet und ausgerollt; wöchentliche Scans von Code, Abhängigkeiten und Container.'],
      ['behoben', 'Ein gelöschtes Dokument konnte kurz nach dem Löschen wieder auf der Platte landen, wenn gerade noch eine Änderung gespeichert wurde.'],
      ['behoben', 'Avatar-Farben und rote Schaltflächen haben jetzt genug Kontrast.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Neu: Einstieg mit Assistent',
    medien: [{ hell: 'einstieg-light.webp', dunkel: 'einstieg-dark.webp', alt: 'Schritt 4 des Einstiegs: sechs Karten für Text, Tabelle, Folien, App, Datenbank und Lerneinheit, jede mit einem kurzen Zweck und einem Beispielauftrag zum Kopieren.' }],
    punkte: [
      ['neu', 'Wer zum ersten Mal kommt, landet im Einstieg: Agent wählen (Claude, Claude Code, ChatGPT, Codex, Cursor/VS Code oder ein anderes MCP-Programm), passende Anleitung zum Verbinden, dann ein Probelauf, der live meldet, sobald dein Agent in CollabHub gearbeitet hat.'],
      ['neu', 'Rundgang durch die sechs Arten mit Beispielaufträgen: So formulierst du, damit dein Agent die richtige Art wählt.'],
      ['neu', 'Der Einstieg bleibt erreichbar: über deinen Namen oben rechts und unter Einbinden & Hilfe. Überspringen geht jederzeit.'],
      ['besser', 'Neue Anleitungen für ChatGPT, Codex sowie Cursor und VS Code unter Einbinden & Hilfe.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Neu: Lerneinheiten',
    medien: [{ hell: 'lerneinheit-light.webp', dunkel: 'lerneinheit-dark.webp', alt: 'Eine Lerneinheit „Brüche vergleichen“ in der Ansicht für Lernende: links die Gliederung mit Abschnitten und Aufgaben, rechts ein Merksatz und eine Auswahlaufgabe, die nach „Prüfen“ als richtig markiert ist.' }],
    punkte: [
      ['neu', 'Neue Art Lerneinheit im offenen Lehrwerk-Format: Kopf mit Fach, Stufe und Lernzielen, Abschnitte und 35 Blocktypen, vom Einstieg über Merksatz und Lösungsbeispiel bis zu Aufgaben wie Lückentext, Zuordnung oder Wahr/Falsch. Gemeinsam live bearbeitbar, mit Hinweisen auf fehlende Angaben.'],
      ['neu', 'Drei Ansichten: Bearbeiten, Lernende (Aufgaben lassen sich prüfen, mit gestuften Hilfen) und Lehrkraft (mit Lösungen und Hinweisen für Lehrkräfte).'],
      ['neu', 'Herunterladen als YAML und als PDF (Arbeitsblatt und Lehrkraftfassung). YAML-Dateien lassen sich über „Importieren“ wieder einlesen. Öffentliche Links zeigen die Fassung für Lernende.'],
      ['neu', 'Agenten legen Lerneinheiten mit create (kind einheit) an und ändern sie mit einheit_edit.'],
      ['besser', 'Barrierefreiheit: Texteditor mit Namen für Bildschirmleser, besserer Kontrast, Links im Text unterstrichen, Werkzeugleisten brechen auf dem Handy um.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Neu: Datenbanken',
    medien: [{ hell: 'datenbank-light.webp', dunkel: 'datenbank-dark.webp', alt: 'Eine Datenbank als Board: Spalten Offen, In Arbeit und Erledigt mit Karten. Rechts ist ein Eintrag geöffnet, mit seinen Feldern und einer eigenen Seite in Markdown.' }],
    punkte: [
      ['neu', 'Neue Art Datenbank: Felder mit Typ (Text, Zahl, Datum, Auswahl, Person, Link, Häkchen) und Einträge, gemeinsam live bearbeitbar.'],
      ['neu', 'Zwei Ansichten: Tabelle zum schnellen Ausfüllen (mit Pfeiltasten) und Board, gruppiert nach einem Auswahlfeld. Karten ziehst du in eine andere Spalte, um den Wert zu ändern.'],
      ['neu', 'Jeder Eintrag hat eine eigene Seite für Notizen in Markdown. Export als CSV, öffentlicher Link zum Lesen (ohne Personen und Seiten).'],
      ['neu', 'Agenten legen Datenbanken mit create (kind db) an und ändern Felder und Einträge mit db_edit.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Apps laufen in einer eigenen Sandbox',
    punkte: [
      ['besser', 'Apps starten jetzt auf einer eigenen, leeren Sandbox-Seite. Ihre Regeln (kein Netz, keine fremden Bilder, kein Zugriff auf Anmeldung und Speicher des Hubs) kommen fest vom Server und lassen sich aus der App heraus nicht umgehen, auch nicht, wenn jemand die Seite direkt öffnet.'],
      ['besser', 'Verlässt eine App ihre Seite, merkt CollabHub das zuverlässiger und startet sie neu.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'E-Mail-Adressen ändern',
    punkte: [
      ['neu', 'Auf der Seite Personen ändern Admins die E-Mail-Adresse einer Person, auch die eigene („E-Mail ändern“). Org-Admins können das für Personen ihrer Domain, die neue Adresse muss in derselben Domain bleiben. Jede Änderung steht im Protokoll.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Neue Diagramme und Farbskala',
    medien: [{ hell: 'diagrammarten-light.webp', dunkel: 'diagrammarten-dark.webp', alt: 'Flächen-, Torten-, Ring- und Streudiagramm, eine Kennzahl mit Trendlinie, eine Farbskala von Rot über Gelb nach Grün und ein Liniendiagramm.' }],
    punkte: [
      ['neu', 'Neue Diagrammarten in Tabellen und auf Folien: gestapelte Balken, Fläche, Ring (mit Summe in der Mitte), Streudiagramm und Kennzahl (große Zahl mit Veränderung zum Vorwert und Verlauf).'],
      ['neu', 'Farbskala für Tabellen: „+ Farbskala“ färbt die Zahlen im markierten Bereich nach ihrem Wert ein, wahlweise Grün, Blau, Rot → Grün oder Grün → Rot. Sie rechnet live mit.'],
      ['besser', 'Im PowerPoint-Export werden auch die neuen Arten echte, bearbeitbare Diagramme; die Kennzahl wird als große Zahl gesetzt.'],
      ['neu', 'Agenten nutzen die neuen Arten mit sheet_view (type, kind scale) und im Folien-Layout chart.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Org-Admins verwalten ihre Domain',
    medien: [{ hell: 'org-admin-light.webp', dunkel: 'org-admin-dark.webp', alt: 'Seite Personen aus Sicht einer Org-Admin: Personen der eigenen Domain mit den Knöpfen Sperren, Entsperren und Dokumente übertragen.' }],
    punkte: [
      ['neu', 'Neue Rolle Org-Admin: Admins ernennen sie auf der Seite Personen. Eine Org-Admin lädt Personen ihrer E-Mail-Domain ein, sperrt und entsperrt sie und sieht im Protokoll, was in ihrer Domain passiert. Inhalte sieht sie nur, wenn sie mit ihr geteilt sind.'],
      ['neu', 'Personen sperren: Wer gesperrt ist, kann sich nicht mehr anmelden, offene Sitzungen und Login-Links enden sofort, Agenten und Schlüssel dieser Person verlieren alle Rechte. Entsperren stellt alles wieder her.'],
      ['neu', 'Die Dokumente einer gesperrten Person lassen sich auf eine andere Person übertragen.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Tabellen: Spaltenfilter',
    medien: [{ hell: 'spaltenfilter-light.webp', dunkel: 'spaltenfilter-dark.webp', alt: 'In der Kopfzeile einer Tabelle hat jede Spalte einen kleinen Pfeil. Das geöffnete Menü zeigt Sortieren, ein Suchfeld „Enthält“ und die Werte der Spalte zum An- und Abhaken. Zeilen mit Mathe sind ausgeblendet.' }],
    punkte: [
      ['neu', 'Filter wie in Excel: Zelle in der Tabelle markieren, „Filter“ drücken. Jede Spalte der Kopfzeile bekommt einen Pfeil, darüber blendest du Werte aus, suchst nach Text oder sortierst.'],
      ['neu', 'Der Filter gilt nur in deiner Ansicht und bleibt im Browser gemerkt. Andere sehen weiter alle Zeilen. Pfeiltasten springen über ausgeblendete Zeilen, Kopieren und Löschen betreffen nur sichtbare Zeilen.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Suche, Sortierung und eigene Seiten im Menü',
    medien: [{ hell: 'suche-light.webp', dunkel: 'suche-dark.webp', alt: 'Oben auf der Übersicht steht ein Suchfeld. Darunter erscheint ein Treffer mit Titel und einem Ausschnitt, in dem das Suchwort markiert ist. Im Kopf stehen Artefakte, Agenten, Protokoll und Personen.' }],
    punkte: [
      ['neu', 'Suche über alles, worauf du Zugriff hast: Titel und Inhalt von Texten, Tabellen, Folien und Apps. Die Taste / springt ins Suchfeld, Enter öffnet den ersten Treffer, Esc leert die Suche. Agenten suchen wie bisher mit dem Werkzeug search.'],
      ['neu', 'Die Übersicht lässt sich sortieren: zuletzt geändert, zuletzt erstellt, Titel A–Z oder nach Art. Die Wahl bleibt gespeichert.'],
      ['besser', 'Im Kopf gibt es jetzt ein Menü: Artefakte (früher „Werkzeuge“), Agenten, Protokoll und für Admins Personen. Jede hat eine eigene Seite, die Übersicht zeigt nur noch die Artefakte.'],
      ['besser', 'Beim Teilen schlägt die Liste zuerst Personen aus deiner eigenen E-Mail-Domain vor. Andere Domains zeigt ein Häkchen.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Öffentliche Links zum Lesen',
    medien: [{ hell: 'oeffentlich-light.webp', dunkel: 'oeffentlich-dark.webp', alt: 'Im Bereich Teilen: Hinweise vor dem öffentlichen Teilen, ein optionaler Passcode, die Gültigkeit und ein Häkchen zur Bestätigung.' }],
    punkte: [
      ['neu', 'Texte, Tabellen und Folien lassen sich unter „Teilen“ öffentlich teilen: Wer den Link hat, kann den aktuellen Stand lesen, auch ohne Konto. Bearbeiten geht dort nie.'],
      ['neu', 'Optional mit Passcode (mindestens 6 Zeichen) und Ablauf nach 1, 7 oder 30 Tagen. Der Link lässt sich jederzeit zurückziehen; man sieht, wie oft er geöffnet wurde.'],
      ['besser', 'Vor dem Anlegen erklärt ein Hinweis, was öffentlich bedeutet, und man bestätigt ihn. Sprecher-Notizen, Kommentare, Versionen und Personen bleiben privat; Suchmaschinen sind ausgesperrt.'],
      ['besser', 'Am Knopf „Teilen ●“ sehen alle, die mitarbeiten, dass ein öffentlicher Link besteht. Apps lassen sich vorerst nicht öffentlich teilen, weil sie Code ausführen.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Sicherheit: Apps, Tabellen und Einbettung gehärtet',
    punkte: [
      ['besser', 'Apps sprechen mit CollabHub nur noch über eine eigene, private Verbindung. Lädt eine App eine fremde Seite, wird sie neu gestartet, und die fremde Seite bekommt weder Daten noch Werkzeuge.'],
      ['besser', 'Bilder in Apps kommen nur noch aus der App selbst, von den Bibliotheks-Servern oder aus hochgeladenen Bildern. So können keine Daten über Bild-Adressen abfließen.'],
      ['besser', 'Die Erlaubnis, Werkzeuge zu nutzen, gilt für genau diesen App-Code. Ändert jemand anderes oder ein Agent den Code, fragt die App neu. Eigene Änderungen behalten die Erlaubnis.'],
      ['behoben', 'Bestimmte Suchmuster in Formeln (XVERWEIS mit Platzhaltern) konnten den Server lange blockieren. Sie werden jetzt in linearer Zeit geprüft.'],
      ['behoben', 'Eine einzelne Zelle sehr weit unten rechts konnte Export und Vorschau lahmlegen. Tabellen reichen jetzt bis Spalte IV und Zeile 100.000.'],
      ['besser', 'Im CSV-Export bekommen Texte, die mit =, +, - oder @ beginnen, ein Hochkomma, damit Excel sie nicht als Formel ausführt. Im xlsx-Export werden Formeln, die ins Netz gehen oder Programme starten (z. B. WEBSERVICE, DDE), nur als Wert gespeichert.'],
      ['besser', 'Eingebettete Ansichten (MCP App) dürfen Werkzeuge nur noch für ihr eigenes Dokument aufrufen.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Tabellen: Rückgängig, Zeilen und Spalten, Sortieren',
    medien: [{ hell: 'tabelle-struktur-light.webp', dunkel: 'tabelle-struktur-dark.webp', alt: 'Rechtsklick auf eine Zelle öffnet ein Menü: Zeile oberhalb oder unterhalb einfügen, Zeile löschen, Spalte links oder rechts einfügen, Spalte löschen, Sortieren A bis Z und Z bis A.' }],
    punkte: [
      ['neu', 'Rückgängig und Wiederholen in Tabellen: ⌘Z und ⌘⇧Z (Strg+Z, Strg+Y) oder die Pfeile oben. Zurückgenommen werden nur die eigenen Änderungen, nicht die anderer Personen oder Agenten.'],
      ['neu', 'Zeilen und Spalten einfügen oder löschen, über „Zeilen & Spalten“ oder per Rechtsklick. Formeln passen sich an wie in Excel: Aus =SUMME(B2:B4) wird nach einer neuen Zeile =SUMME(B2:B5). Auch Diagramme und Pivots rücken mit.'],
      ['neu', 'Sortieren A → Z und Z → A nach der markierten Spalte. Ohne Markierung wird die zusammenhängende Tabelle sortiert, die Kopfzeile bleibt oben.'],
      ['neu', 'Ein Klick auf einen Spalten- oder Zeilenkopf markiert die ganze Spalte oder Zeile.'],
      ['neu', 'Agenten können dasselbe mit dem Werkzeug sheet_structure.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Apps: mehr Möglichkeiten, Import und Export',
    punkte: [
      ['behoben', 'In Safari und Buzz blieb eine App manchmal weiß und leer, vor allem im dunklen Modus. Sie startet jetzt zuverlässig und erst, wenn ihr Code geladen ist.'],
      ['neu', 'Apps lassen sich als HTML-Datei herunterladen (↓ HTML) und über „Importieren“ auf der Übersicht wieder anlegen, etwa in einem anderen Konto. Markdown-Dateien werden dort zu Texten.'],
      ['neu', 'Apps dürfen jetzt in die Zwischenablage kopieren, in den Vollbildmodus gehen und Web Worker nutzen.'],
      ['besser', 'Wer eine App nicht besitzt, sieht sie gleich als App statt mit dem Code daneben.'],
      ['besser', 'Die Kachel einer App auf der Übersicht zeigt jetzt ein Bild der App, wie sie zuletzt bei der Besitzer:in aussah, statt eines leeren Fensters.'],
      ['neu', 'Für App-Bauer: collabhub.entries(prefix) liest viele Einträge auf einmal, collabhub.open(id) öffnet ein Dokument des Hubs, collabhub.me() sagt mit isOwner, ob man die App besitzt. Der Leitfaden (app_guide) erklärt, wie gleichzeitiges Schreiben ohne Verluste klappt.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Login-Links leichter weitergeben',
    punkte: [
      ['besser', 'Nach „Login-Link erzeugen“ springt die Seite nicht mehr nach oben, sondern bleibt beim neuen Link stehen. Daneben kopiert ein Knopf „Kopieren“ den Link in die Zwischenablage.'],
      ['besser', 'Dasselbe gilt für neue Agenten-Schlüssel.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Folien: Formatierleiste auf der Folie',
    medien: [{ hell: 'folien-leiste-light.webp', dunkel: 'folien-leiste-dark.webp', alt: 'Über der Folie erscheint eine Leiste mit Fett, Kursiv, Durchgestrichen, Link, Aufzählung, nummerierter Liste und Zitat, während im Textfeld der Folie getippt wird.' }],
    punkte: [
      ['neu', 'Wer auf einer Folie in ein Textfeld klickt, bekommt über der Folie eine Formatierleiste: fett, kursiv, durchgestrichen, Link, Aufzählung, nummerierte Liste und Zitat. Ein zweiter Klick nimmt das Format wieder weg.'],
      ['neu', 'Tastenkürzel im Textfeld: ⌘B (Strg+B) fett, ⌘I kursiv, ⌘K Link.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Übersicht mit Seiten',
    medien: [{ hell: 'seiten-light.webp', dunkel: 'seiten-dark.webp', alt: 'Seitenleiste unter den Kacheln: Zurück, die Seiten 1 bis 6 mit Seite 4 hervorgehoben, Weiter.' }],
    punkte: [
      ['besser', 'Die Übersicht blättert jetzt in Seiten zu je 24 Kacheln statt mit „Mehr laden“. Unter den Kacheln stehen Zurück, Weiter und die Seitenzahlen.'],
      ['besser', 'Seite und Filter stehen in der Adresse (z. B. ?seite=2&art=slides). So lassen sie sich als Lesezeichen speichern, und die Zurück-Taste des Browsers springt auf die vorige Seite.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Kacheln mit Vorschau',
    medien: [{ hell: 'kacheln-light.webp', dunkel: 'kacheln-dark.webp', alt: 'Vier Kacheln auf der Übersicht mit Vorschaubildern: eine App, die erste Folie eines Foliensatzes, ein Tabellenausschnitt und der Anfang eines Textes.' }],
    punkte: [
      ['neu', 'Jede Kachel auf der Übersicht zeigt jetzt eine Vorschau: bei Folien die erste Folie im Design des Satzes, bei Tabellen die ersten Zellen, bei Texten Überschriften und Anfang, bei Apps ein kleines Fenster mit dem Titel. Die Vorschau erneuert sich, sobald sich etwas ändert.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Beta mit Versionsnummer',
    punkte: [
      ['besser', 'Im Kopf steht jetzt „Beta“ statt „Prototyp“, dazu die Version (die ersten Zeichen des Commits). Bei einer Fehlermeldung hilft es, sie mit anzugeben.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Folien: Tabelle, Diagramm, Karten und Zeitstrahl',
    medien: [{ hell: 'layouts-light.webp', dunkel: 'layouts-dark.webp', alt: 'Vier neue Folien-Layouts: Säulendiagramm mit zwei Reihen, Tabelle, drei Karten nebeneinander und ein Zeitstrahl mit drei Schritten.' }],
    punkte: [
      ['neu', 'Vier neue Layouts: Tabelle, Diagramm (Balken, Linie, Torte), Karten und Zeitstrahl. Alles steht als einfacher Text im Feld: eine Markdown-Tabelle, Zeilen wie „März: 25“ oder eine Liste wie „- 2025: Pilot“. Beim Umstellen auf ein neues Layout erscheint ein Beispiel.'],
      ['neu', 'Diagramm und Tabelle lassen sich aus einer CollabHub-Tabelle füllen: Tabelle und Bereich wählen (z. B. A1:C5), „Übernehmen“. Ein zweiter Klick holt die aktuellen Werte.'],
      ['neu', 'Im PowerPoint-Export werden Diagramme echte PowerPoint-Diagramme mit eingebetteten Daten, die sich dort weiter bearbeiten lassen. Tabelle, Karten und Zeitstrahl kommen in den Farben des Designs mit.'],
      ['neu', 'Agenten nutzen die Layouts über slides_edit (table, chart, cards, timeline) und können ein Diagramm mit from_sheet direkt aus einer Tabelle füllen.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Text-Editor mit Formatierleiste',
    medien: [{ hell: 'toolbar-light.webp', dunkel: 'toolbar-dark.webp', alt: 'Text-Editor mit Leiste über dem Text: Absatzformat, fett, kursiv, durchgestrichen, Code, Link, Listen, Checkliste, Zitat, Tabelle, Trennlinie, Rückgängig.' }],
    punkte: [
      ['neu', 'Über dem Text steht jetzt eine Leiste zum Formatieren: Überschrift 1–3, fett, kursiv, durchgestrichen, Code, Link, Aufzählung, nummerierte Liste, Checkliste, Zitat, Tabelle und Trennlinie. Ein zweiter Klick nimmt das Format wieder weg.'],
      ['neu', 'Tastenkürzel: ⌘/Strg+B fett, +I kursiv, +K Link, +E Code; ⌘/Strg+⌥/Alt+1–3 Überschrift, +0 normaler Text. Die Kürzel stehen auch im Hinweis der Knöpfe.'],
      ['besser', 'Rückgängig und Wiederholen (Knöpfe und ⌘/Strg+Z) nehmen nur eigene Änderungen zurück, nicht die von anderen Personen oder Agenten im selben Text.'],
      ['besser', 'Markierter Text ist im dunklen Modus wieder gut lesbar; Checklisten zeigen in der Vorschau Kästchen statt Punkte.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Folien direkt auf der Folie bearbeiten',
    medien: [{ hell: 'direkt-light.webp', dunkel: 'direkt-dark.webp', alt: 'Text wird direkt auf der Folie bearbeitet, das Feld rechts zieht live mit.' }],
    punkte: [
      ['neu', 'Titel und Text lassen sich direkt auf der Folie bearbeiten: hineinklicken und tippen. Text bleibt Markdown (z. B. „- “ für Stichpunkte, **fett**); beim Verlassen erscheint er formatiert. Enter oder Esc beendet das Bearbeiten des Titels.'],
      ['besser', 'Das gilt auch für importierte PowerPoint-Folien. Die Felder rechts bleiben und ziehen live mit.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Folien: Designs wie eine Masterfolie',
    medien: [{ hell: 'design-light.webp', dunkel: 'design-dark.webp', alt: 'Foliensatz mit der Vorlage „Klassisch“: Reiter Design mit Vorlagen, Farben, Schrift, Logo, Fußzeile und Foliennummern.' }],
    punkte: [
      ['neu', 'Reiter „Design“ neben „Folie“: ein Design für alle Folien eines Satzes, wie eine Masterfolie. Fünf Vorlagen (Minze, Klassisch, Nacht, Papier, Kontrast) oder eigene Farben für Hintergrund, Text, Akzent, Titel- und Kapitelfolien, dazu Schrift, Logo, Fußzeile und Foliennummern.'],
      ['neu', 'Ist eine Farbkombination schwer lesbar, warnt der Design-Bereich mit dem Kontrastwert.'],
      ['neu', 'Beim PowerPoint-Export landen Farben und Schrift im Master der Datei; Logo, Fußzeile und Nummern stehen auf jeder Folie. Beim Import übernimmt CollabHub Farben und Schrift aus dem Master der pptx.'],
      ['neu', 'Agenten setzen das Design mit dem Werkzeug slides_theme und sehen es beim Lesen eines Foliensatzes.']
    ]
  },
  {
    datum: '2026-12-18', titel: '„Neu“ seitenweise, Kopfzeile durchscheinend, Feedback',
    punkte: [
      ['neu', 'Unten auf jeder Seite und in der Hilfe: „Fehler oder Idee melden“. Der Link öffnet ein neues Issue im öffentlichen Code-Verzeichnis.'],
      ['besser', 'Diese Seite zeigt zuerst die neuesten 10 Einträge; ältere kommen mit „Ältere laden“ dazu, auch ohne JavaScript.'],
      ['besser', 'Die feste Kopfzeile ist leicht durchscheinend; darunter vorbeiziehende Inhalte erscheinen weichgezeichnet.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Kopfzeile bleibt stehen',
    punkte: [
      ['besser', 'Auf der Übersicht, unter „Neu“ und in der Hilfe bleibt die Kopfzeile beim Scrollen oben stehen; Sprungmarken in der Hilfe landen nicht mehr darunter.'],
      ['behoben', 'In der Hilfe stand bei der Buzz-Anleitung statt der Server-Adresse ein Platzhalter.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Agenten: Tabellen in Ausschnitten, Listen seitenweise',
    punkte: [
      ['besser', 'Agenten sehen beim Lesen einer Tabelle auch die übergelaufenen Ergebnisse von FILTER, SORTIEREN und Co. und wissen, welche Zellen sie nicht beschreiben sollen.'],
      ['neu', 'Große Tabellen lesen Agenten jetzt in Ausschnitten (z. B. A1:F200), statt alles auf einmal zu laden.'],
      ['neu', 'Agenten blättern bei list und search seitenweise (Standard 50, höchstens 200 je Abruf), statt immer alles auf einmal zu bekommen.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Übersicht bleibt schnell, auch mit vielen Dokumenten',
    punkte: [
      ['besser', 'Die Übersicht zeigt die neuesten 24 Dokumente, weitere mit „Mehr laden“. Die Filter Meine, Mit mir geteilt und die Arten fragen dabei den Server und finden so auch ältere Dokumente.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Folien: Referentenansicht, PDF, Bilder hochladen',
    medien: [{ hell: 'referent-light.webp', dunkel: 'referent-dark.webp', alt: 'Referentenansicht: links die aktuelle Folie, rechts die nächste Folie und die Sprechernotizen, unten Weiter, Zeit und Uhr.' }],
    punkte: [
      ['neu', 'Referentenansicht (Pfeil neben „Präsentieren“): ein zweites Fenster, das die aktuelle und die nächste Folie, die Sprechernotizen, die Zeit seit Beginn und die Uhrzeit zeigt. Weiterschalten geht in beiden Fenstern.'],
      ['neu', 'Folien als PDF: Im Menü „↓“ öffnet „PDF (Drucken)“ alle Folien im Druckdialog, dort „Als PDF sichern“ wählen.'],
      ['neu', 'Bilder für Folien direkt hochladen (PNG, JPEG, GIF, WebP bis 8 MB), statt eine Adresse einzutragen. Sie kommen auch in den PowerPoint-Export mit.'],
      ['neu', 'Rückgängig und Wiederholen (↶ ↷ unter den Feldern oder Strg/⌘+Z) für die eigenen Änderungen an Folien; Änderungen anderer bleiben unberührt.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Filter: Meine und mit mir geteilt',
    medien: [{ hell: 'filter-light.webp', dunkel: 'filter-dark.webp', alt: 'Übersicht mit den Filtern Alle, Meine und Mit mir geteilt neben der Auswahl nach Art.' }],
    punkte: [
      ['neu', 'Auf der Übersicht lässt sich filtern: Alle, Meine (selbst angelegt) oder Mit mir geteilt (für alle freigegeben oder mich eingeladen). Die Zahlen zeigen, wie viele es jeweils sind.'],
      ['besser', 'Der Filter lässt sich mit der Auswahl nach Art kombinieren und bleibt beim nächsten Besuch eingestellt.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'XVERWEIS, FILTER, SORTIEREN und EINDEUTIG',
    medien: [{ hell: 'dynamisch-light.webp', dunkel: 'dynamisch-dark.webp', alt: 'Tabelle mit FILTER, SORTIEREN und EINDEUTIG: die Ergebnisse laufen kursiv in die Nachbarzellen über.' }],
    punkte: [
      ['neu', 'Tabellen kennen XVERWEIS (XLOOKUP), FILTER, SORTIEREN (SORT) und EINDEUTIG (UNIQUE) wie in Excel 365.'],
      ['neu', 'Ergebnisse mit mehreren Werten laufen in die Nachbarzellen über (kursiv dargestellt; die Formelzeile zeigt, woher sie kommen). Steht dort schon etwas, erscheint #SPILL!.'],
      ['besser', 'Beim Excel-Export bleiben diese Formeln echte Excel-Formeln.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Sicherer und stabiler',
    punkte: [
      ['behoben', 'Eine fehlerhafte Anfrage konnte den Server neu starten lassen. Das geht nicht mehr, und bei einem unerwarteten Fehler wird vorher alles gespeichert.'],
      ['besser', 'Ist ein Huddle voll (6 Personen), sagt der Server das jetzt selbst, statt weitere Teilnehmende anzunehmen.'],
      ['besser', 'Anmelde- und Zustimmungsseiten lassen sich nicht mehr in fremde Seiten einbetten. So kann niemand einen Klick auf „Erlauben“ unterschieben.'],
      ['besser', 'Microsoft-Anmeldung: nur Konten aus freigegebenen Organisationen, fest an das Microsoft-Konto gebunden statt an die E-Mail-Adresse.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'PowerPoint mit Bildern und Notizen',
    medien: [{ hell: 'pptx-bilder-light.webp', dunkel: 'pptx-bilder-dark.webp', alt: 'Aus PowerPoint importierte Folie mit Bild, Bildunterschrift und Sprechernotiz.' }],
    punkte: [
      ['neu', 'Beim PowerPoint-Import kommen Bilder mit: Eine Folie mit Bild und wenig Text wird zur Folie „Bild“, der Text zur Bildunterschrift.'],
      ['neu', 'Beim PowerPoint-Export stehen die Sprechernotizen jetzt in der Datei und erscheinen in PowerPoint und Keynote unter der Folie.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Diagramme und Pivot-Tabellen',
    medien: [{ hell: 'diagramme-light.mp4', dunkel: 'diagramme-dark.mp4', alt: 'Bereich markieren, „+ Diagramm“ wählen, speichern – ändert sich eine Zahl, wächst der Balken mit.' }],
    punkte: [
      ['neu', 'Tabellen: Bereich markieren (Shift+Klick, Ziehen oder Shift+Pfeile) und „+ Diagramm“ (Balken, Linie, Torte) oder „+ Pivot“ wählen. Die Auswertung erscheint neben der Tabelle und rechnet live mit, wenn sich Zahlen ändern.'],
      ['neu', 'Agenten legen Diagramme und Pivots mit dem Werkzeug sheet_view an; beim Lesen einer Tabelle sehen sie die Ergebnisse mit.'],
      ['besser', 'Markierte Bereiche lassen sich kopieren und auf einmal leeren. Beim Excel-Export kommt jede Pivot-Tabelle als eigenes Blatt mit.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Ältere Links funktionieren wieder',
    punkte: [
      ['behoben', 'Ältere Links auf Dokumente zeigten nur eine leere Seite. Sie führen jetzt automatisch zur aktuellen Adresse.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Audio-Huddles',
    medien: [{ hell: 'huddle-light.webp', alt: 'Huddle-Leiste über dem Dokument: wer spricht, Stummschalten, Verlassen.' }],
    punkte: [
      ['neu', 'In jedem Dokument „Huddle“: wer gerade im selben Dokument ist, kann mitsprechen. Bis zu 6 Personen, Stummschalten, Sprech-Anzeige an den Avataren.'],
      ['neu', 'Der Ton läuft direkt zwischen den Browsern (WebRTC); der Hub vermittelt nur die Verbindung und speichert nichts.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Bessere Apps',
    medien: [{ hell: 'apps-light.webp', dunkel: 'apps-dark.webp', alt: 'Neue App mit Grundgerüst: Code links, laufende App rechts.' }],
    punkte: [
      ['neu', 'Leitfaden für Agenten (Werkzeug app_guide): was in Apps geht, die Schnittstelle collabhub und Gestaltungsregeln. Nach dem Vorbild von nod.'],
      ['besser', 'Neue Apps starten mit einem Grundgerüst in hell und dunkel im Stil des Hubs, das auch schmal neben dem Chat funktioniert.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'PowerPoint',
    medien: [{ hell: 'powerpoint-light.webp', dunkel: 'powerpoint-dark.webp', alt: 'Importierter Foliensatz mit Knopf „↓ pptx“ zum Herunterladen.' }],
    punkte: [
      ['neu', 'Folien als PowerPoint herunterladen („↓ pptx“). Renderer aus Cloudflare OS.'],
      ['neu', 'PowerPoint importieren: Titel, Texte, Stichpunkte, zwei Spalten und Sprechernotizen werden zu Folien (Bilder noch nicht).'],
      ['neu', 'Für Agenten: Werkzeuge import_slides und export_slides.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Tabellen wie in Excel',
    medien: [{ hell: 'tabellen-light.webp', dunkel: 'tabellen-dark.webp', alt: 'Importierte Tabelle mit deutschen Formeln wie SUMME und SVERWEIS.' }],
    punkte: [
      ['neu', 'Rund 140 Excel-Funktionen (SVERWEIS, SUMMEWENNS, WENNFEHLER, INDEX/VERGLEICH, Datum, Text …), deutsch mit „;“ oder englisch mit „,“. Rechenkern aus Cloudflare OS.'],
      ['neu', 'Importieren auf der Startseite: xlsx, xls, ods und csv werden zur Tabelle, Formeln bleiben erhalten.'],
      ['neu', 'In jeder Tabelle „↓ xlsx“ (mit Formeln) und „↓ csv“.'],
      ['neu', 'Für Agenten: Werkzeuge import_table und export_table.'],
      ['behoben', 'CSV-Dateien mit „;“ zerreißen deutsche Formeln nicht mehr.'],
      ['neu', 'Diese Seite: was sich geändert hat.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Eigene Adresse und App-Rechte',
    punkte: [
      ['neu', 'Neue Adresse collabhub.pansophia.de.'],
      ['neu', 'App-Rechte: Besitzer:innen legen fest, was eine App darf (Werkzeuge, KI, Speicher); wer die App nutzt, erlaubt Werkzeuge einzeln.'],
      ['besser', 'Anmeldeseite: Login-Link einfügen, danach geht es direkt weiter (z. B. zur Freigabe für Claude).'],
      ['besser', 'App-Schnittstelle heißt jetzt collabhub (werkzeuge geht weiter).'],
      ['neu', 'Protokoll zeigt, ob ein Mensch, ein Agent oder beide etwas geändert haben.'],
      ['besser', 'Markenneutral; neues Werkzeug rename.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'CollabHub',
    punkte: [
      ['neu', 'Neuer Name und neue Gestaltung mit Dunkelmodus und Papierfalt-Bildern.'],
      ['neu', 'Hilfeseite zum Einbinden in Claude, Claude Code, Nod, Buzz-Agenten und die Kommandozeile; Kommandozeilen-Werkzeug collabhub.'],
      ['neu', 'Suche über alles, „Als Vorlage kopieren“, Protokoll der Agenten-Änderungen.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Erster Prototyp',
    punkte: [
      ['neu', 'Texte, Tabellen, Folien und Apps, live gemeinsam für Menschen und Agenten.'],
      ['neu', 'MCP-Server mit Anmeldung (OAuth oder Schlüssel), MCP App für die Anzeige im Chat.'],
      ['neu', 'Kommentare, Versionen und Wiederherstellen.']
    ]
  }
]
