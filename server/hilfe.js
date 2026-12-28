// Hilfe zu den Modulen (Arten), zu gemeinsamen Funktionen und zu den Buzz-Plugins: /hilfe (Übersicht) und /hilfe/:id.
// Bei jeder sichtbaren Änderung an einer Art hier mitpflegen (test/hilfe.test.mjs prüft, dass jede Art eine Seite hat).
// Texte: **fett** und `Code` erlaubt, sonst reiner Text. bild: Dateiname in web/neu ohne -light/-dark.webp.
import { CHANGELOG } from './changelog.js'
import { icon, kindTile } from '../shared/icons.js'
import { layout, top, esc, medium, copyRow, COPY_SCRIPT } from './pages.js'

const MODULE = [
  {
    id: 'text', art: 'text', name: 'Text', kurz: 'Briefe, Protokolle und Konzepte gemeinsam schreiben',
    wofuer: 'Für alles, was man liest: Protokolle, Elternbriefe, Konzepte, Notizen. Mehrere Menschen und Agenten schreiben gleichzeitig.',
    bild: 'text-direkt',
    start: ['**Neu → Text** wählen und oben den Titel eintragen.', 'In den Text klicken und schreiben. Überschriften, Listen und Links stehen in der Leiste.', '**/** am Zeilenanfang öffnet ein Menü mit Überschriften, Listen, Tabelle, Bild und mehr.'],
    teile: [
      ['Einfügen', ['**Bilder** aus der Zwischenablage, per Ziehen oder über das Bild-Symbol. Ein Klick auf das Bild ändert Größe und Beschreibung.', '**Tabellen** bearbeitest du direkt in der Zelle, Tab springt weiter.', 'Unter **Einfügen** findest du Formel (LaTeX), Diagramm (Mermaid), Hinweis, Fußnote und Inhaltsverzeichnis.', 'Text aus Word, Google Docs oder dem Web behält beim Einfügen Überschriften, Listen und Tabellen.']],
      ['Vorschlagen statt ändern', ['Oben rechts den Modus **Vorschlagen** wählen. Deine Änderungen erscheinen dann als Vorschläge, die andere annehmen oder ablehnen.', 'Die Vorschläge stehen bei den Kommentaren. Auch Agenten können vorschlagen, annehmen können nur Menschen.', 'Weitere Modi: **Nur lesen** und **Markdown-Quelltext**.']],
      ['Mitnehmen', ['Im Menü **…**: PDF, Word oder Markdown.', 'Markdown-Dateien kommen über **Neu → Datei importieren** herein.', 'Im Word-Export stehen Diagramme vorerst als Quelltext.']]
    ],
    tasten: [['⌘/Strg + B', 'fett'], ['⌘/Strg + I', 'kursiv'], ['⌘/Strg + K', 'Link'], ['⌘/Strg + Z', 'eigene Änderung zurücknehmen']],
    agent: ['Schreib in CollabHub einen Text mit dem Protokoll unserer Sitzung von heute.', 'Lies diesen Text und schlag kürzere Formulierungen vor, ohne ihn direkt zu ändern.']
  },
  {
    id: 'tabelle', art: 'sheet', name: 'Tabelle', kurz: 'Listen, Formeln und Diagramme wie in Excel',
    wofuer: 'Für Zahlen und Listen: Budget, Terminplan, Auswertung. Rund 140 Excel-Funktionen, deutsch oder englisch.',
    bild: 'tabelle-bedingt',
    start: ['**Neu → Tabelle** wählen. Vorhandene Excel- oder CSV-Dateien holst du über **Neu → Datei importieren**.', 'Zelle anklicken und tippen. Eine Formel beginnt mit =, zum Beispiel `=SUMME(B2:B5)`.', 'Einen Bereich markierst du durch Ziehen oder mit Umschalt und den Pfeiltasten.'],
    teile: [
      ['Unter „Einfügen“', ['**Auswahl:** feste Werte für eine Spalte, zum Beispiel Offen, In Arbeit, Erledigt.', '**Diagramm** und **Pivot-Tabelle** aus dem markierten Bereich. Beide rechnen live mit.', '**Bedingte Formatierung:** Zellen oder ganze Zeilen färben sich nach ihrem Wert, etwa rot bei „Datum vor heute“.', '**Farbskala:** färbt Zahlen von niedrig bis hoch.']],
      ['Sortieren und filtern', ['Zelle in der Liste anklicken, dann **Filter**. Jede Spalte bekommt einen Pfeil zum Filtern und Sortieren.', 'Der Filter gilt nur in deiner Ansicht, andere sehen weiter alle Zeilen. Sortieren ändert die Tabelle für alle.', 'Zeilen und Spalten fügst du per Rechtsklick ein, Formeln passen sich an.']],
      ['Mitnehmen', ['Im Menü **…**: PDF, Excel (mit Formeln) oder CSV (nur Werte).', 'Beim Excel-Import kommen Farbskalen, Datenbalken und Symbole nicht mit.']]
    ],
    tasten: [['Enter / Tab', 'nächste Zelle unten / rechts'], ['F2', 'Zelle bearbeiten'], ['Leertaste', 'Auswahlliste öffnen'], ['⌘/Strg + Z', 'eigene Änderung zurücknehmen']],
    agent: ['Leg in CollabHub eine Tabelle mit unserem Budget an, mit Summenzeile und Balkendiagramm.', 'Färbe in dieser Tabelle alle Zeilen grün, deren Status „Erledigt“ ist.']
  },
  {
    id: 'praesentation', art: 'presenton', name: 'Präsentation', kurz: 'Fertig gestaltete Vorlagen, du füllst nur den Inhalt',
    wofuer: 'Für Vorträge, die schnell gut aussehen sollen. Du wählst eine von elf Vorlagen oder deine eigene, jede bringt 9 bis 32 Layouts mit. Wer eine Folie frei gestalten will, nimmt die leere Folie.',
    bild: 'hilfe-praesentation', alt: 'Präsentation mit Vorlage: links die Folienleiste, in der Mitte die Folie, darunter die Notizen, oben der Knopf Präsentieren.',
    start: ['**Neu → Präsentation** wählen, dann in der Leiste die **Vorlage**.', '**Neue Folie** öffnet die Layouts der Vorlage, etwa Titel, Karten, Kennzahlen, Zeitstrahl oder Diagramm.', 'Text direkt auf der Folie anklicken und überschreiben.'],
    teile: [
      ['Bearbeiten', ['**Layout** wechselt die Anordnung, der Inhalt zieht mit. Auch die Vorlage lässt sich später wechseln.', 'Folien ordnest du links durch Ziehen oder in der **Rasteransicht**.', 'Ändert gerade jemand eine Folie, ist sie für andere kurz gesperrt. **Trotzdem bearbeiten** hebt das auf.', '**Klassifizieren** oben neben dem Titel kennzeichnet alle Folien, zum Beispiel als „Intern“.']],
      ['Einfügen', ['**Bild** lädt ein Bild hoch oder sucht bei MUNDO, der freien Mediathek der Länder. Der Bildnachweis kommt automatisch auf die Folie.', 'Ein vorhandenes Bild per Doppelklick wählen, dann **Bild ersetzen**.', '**Element** bringt Tabellen, Diagramme, Infografiken, Formeln und Icons auf die Folie, in den Farben der Vorlage.', 'Icons suchst du auf Deutsch oder Englisch, zum Beispiel „Schule“ oder „Rakete“.', 'Eingefügtes anklicken öffnet eine Leiste zum Ändern, etwa für die Daten eines Diagramms. Eine Formel änderst du per Doppelklick.']],
      ['Frei gestalten', ['**Neue Folie → Leere Folie** oder **Nur Titel**: Texte, Bilder und Formen legst du ab, wo du willst.', '**Anordnen → Layout auflösen** macht aus einer fertigen Folie einzelne Teile, die du verschieben kannst. **Layout** ordnet den Inhalt wieder ein.', 'Mehrere Teile mit Umschalt + Klick wählen, dann unter **Anordnen** ausrichten oder verteilen. Ein einzelnes Teil richtet sich an der Folie aus.', 'Der Hintergrund liegt fest und verrutscht nicht.']],
      ['Eigene Vorlage aus PowerPoint', ['Im Menü **…** auf **Eigene Vorlagen (PowerPoint)**, dann die Datei deiner Schule oder Organisation wählen (.pptx oder .potx).', 'CollabHub übernimmt Farben, Schriften, Logo und Hintergrund. In der Vorschau passt du sie an, dann **Speichern und verwenden**.', 'Die Folienlayouts kommen von CollabHub, nicht aus der Datei. Fehlt eine Schrift, nimmt CollabHub eine ähnliche.', 'Nur du siehst deine Vorlagen in der Auswahl. Wer eine Präsentation damit öffnet, sieht sie trotzdem richtig.', 'Gelöschte Vorlagen liegen 30 Tage im Papierkorb. Präsentationen damit bleiben, wie sie sind.']],
      ['Präsentieren', ['**Präsentieren** startet ab der aktuellen Folie. Im Pfeil daneben: von Anfang an oder mit Referentenansicht (Notizen, nächste Folie, Zeit).']],
      ['Mitnehmen', ['Im Menü **…**: PowerPoint oder PDF.', 'Ein öffentlicher Link unter **Teilen** zeigt die Folien zum Ansehen und Präsentieren, ohne Notizen und ausgeblendete Folien.']]
    ],
    tasten: [['Pfeiltasten', 'gewähltes Teil verschieben, mit Umschalt in größeren Schritten'], ['Strg/⌘ + A', 'alle Teile der Folie auswählen'], ['Strg/⌘ + D', 'gewähltes Teil duplizieren'], ['F5', 'ab der aktuellen Folie präsentieren'], ['Umschalt + F5', 'von Anfang an präsentieren']],
    agent: ['Mach aus diesem Text eine Präsentation in CollabHub: acht Folien mit Sprechernotizen.']
  },
  {
    id: 'whiteboard', art: 'tafel', name: 'Whiteboard', kurz: 'Ideen sammeln, zeichnen und Workshops moderieren',
    wofuer: 'Für alles, was man lieber zeichnet: Brainstorming, Ablauf, Mindmap, Retrospektive. Ihr arbeitet live zusammen und stimmt direkt auf dem Whiteboard ab.',
    bild: 'whiteboard-workshop',
    start: ['**Neu → Whiteboard** wählen.', 'Mit einer **Vorlage** beginnen oder oben ein Werkzeug nehmen: Notiz, Form, Pfeil, Text, Stift.', 'Doppelklick auf eine Notiz oder Form schreibt Text hinein.'],
    teile: [
      ['Vorlagen', ['Rund 60 Vorlagen, etwa Kanban, Mindmap, Retrospektive, SWOT und Workshop-Ablauf, dazu Bausteine und Symbole.', 'Vorlagen kommen zu dem dazu, was schon auf dem Whiteboard liegt.']],
      ['Workshop moderieren', ['**Moderation** startet Abstimmungen, Umfragen und einen Ablauf mit Zeiten. Der **Timer** läuft bei allen.', 'Im privaten Modus sehen die anderen neue Notizen erst, wenn du sie aufdeckst.', 'Sperren: Dann können Mitarbeitende nur noch Notizen beitragen und abstimmen.', 'Moderieren darf, wem das Whiteboard gehört. Unter **Teilen → Moderation** erlaubst du es allen Mitarbeitenden.']],
      ['Mit Stift zeichnen', ['Mit dem Apple Pencil oder einem anderen Stift schreibst du sofort los. Drückst du fester, wird der Strich dicker, wenn dein Stift das kann.', 'Sobald du den Stift benutzt, zeichnen Finger und Handballen nicht mehr mit. Ein Finger verschiebt die Fläche, zwei zoomen.', 'Doch mit dem Finger zeichnen: in den Einstellungen des Whiteboards **Nach einem Stift verschieben Finger nur die Fläche** ausschalten.']],
      ['Zeigen', ['Der **Laserpointer** (Taste K) zeigt den anderen, worüber du sprichst. Der Strich verschwindet von selbst.', '**Präsentieren** führt durch die Rahmen wie durch Folien.', '**Zu mir holen** bittet andere, deiner Ansicht zu folgen.']],
      ['Mitnehmen', ['**Exportieren** in der Zeichenfläche: PNG, SVG, PDF oder PowerPoint, auch nur ein Ausschnitt.', 'Im Menü **…**: PDF, Bild oder Whiteboard-Datei. Die Datei kommt über **Neu → Datei importieren** wieder herein.', 'Ein öffentlicher Link zeigt das Whiteboard zum Ansehen. Verborgene Inhalte bleiben verborgen.']]
    ],
    tasten: [['V', 'auswählen'], ['N', 'Notiz'], ['T', 'Text'], ['P', 'Stift'], ['K', 'Laserpointer'], ['Strg/⌘ + K', 'alle Befehle suchen'], ['?', 'alle Tastenkürzel']],
    agent: ['Leg in CollabHub ein Whiteboard mit einer Mindmap zu unseren Projektideen an.']
  },
  {
    id: 'whiteboard-klassisch', art: 'board', name: 'Whiteboard (klassisch)', kurz: 'Das bisherige Whiteboard mit Excalidraw',
    wofuer: 'Deine bisherigen Whiteboards bleiben, wie sie sind, und lassen sich weiter bearbeiten. Die Zeichenfläche ist Excalidraw. Für Neues nimmst du am besten das Modul **Whiteboard**.',
    bild: 'petrolnacht',
    start: ['**Neu → Whiteboard (klassisch)** wählen.', 'Oben ein Werkzeug nehmen (Form, Pfeil, Text, Stift) und auf der Fläche ziehen.', 'Doppelklick in eine Form schreibt Text hinein.'],
    teile: [
      ['Ins neue Whiteboard übernehmen', ['Im Menü **…** auf **Als neues Whiteboard kopieren**. Es entsteht eine Kopie mit Formen, Texten, Pfeilen, Bildern und Zeichnungen, das Original bleibt.', 'Der handgezeichnete Stil, Füllmuster, Transparenz und zugeschnittene Bilder sehen in der Kopie einfacher aus.']],
      ['Gut zu wissen', ['Pfeile, die du von Form zu Form ziehst, bleiben verbunden, auch wenn du die Formen verschiebst.', 'Bilder fügst du aus der Zwischenablage oder über das Bild-Werkzeug ein.', 'Leertaste halten und ziehen verschiebt die Ansicht.']],
      ['Mit Stift zeichnen', ['Mit dem Apple Pencil oder einem anderen Stift schreibst du sofort los. Drückst du fester, wird der Strich dicker, wenn dein Stift das kann.', 'Sobald du den Stift benutzt, zeichnen Finger und Handballen nicht mehr mit. Ein Finger verschiebt die Fläche, zoomen kannst du mit den Knöpfen **+** und **−** unten.', 'Mit dem Finger zeichnen: in der Werkzeugleiste den **Stift-Modus** ausschalten.']],
      ['Mitnehmen', ['Im Hauptmenü (☰) der Zeichenfläche: Bild als PNG oder SVG.', 'Im Menü **…**: PDF oder Excalidraw-Datei. Excalidraw-Dateien kommen über **Neu → Datei importieren** auch wieder herein.', 'Ein öffentlicher Link zeigt das Whiteboard als Bild.']]
    ],
    agent: ['Kopiere mein klassisches Whiteboard „Projektideen“ und ergänze dort zwei Notizen.']
  },
  {
    id: 'datenbank', art: 'db', name: 'Datenbank', kurz: 'Aufgaben und Einträge als Board oder Tabelle',
    wofuer: 'Für gleichartige Einträge mit festen Feldern: Aufgaben, Ausleihe, Kontakte. Auch die Tickets aus Buzz sind eine Datenbank.',
    bild: 'kopf-board',
    start: ['**Neu → Datenbank** wählen.', 'Mit **+ Feld** Felder anlegen: Text, Zahl, Datum, Auswahl, Person, Link oder Häkchen.', 'Mit **+ Eintrag** Einträge anlegen und zwischen **Board** und **Tabelle** wechseln.'],
    teile: [
      ['Arbeiten mit Einträgen', ['Im Board ziehst du Karten in eine andere Spalte, das ändert zum Beispiel den Status.', 'Ein Klick auf den Eintrag öffnet seine Seite mit Feldern und Notizen.', '**+ Asset verknüpfen** verbindet den Eintrag mit Texten, Tabellen oder Folien.', '**Kommentieren** im Eintrag hält die Diskussion genau dort.', 'Nach verantwortlicher Person filterst du oben in der Leiste.']],
      ['Mitnehmen', ['Im Menü **…**: PDF (mit den Seiten der Einträge) oder CSV.', 'Ein öffentlicher Link zeigt die Einträge ohne Personen und ohne die Seiten dahinter.']]
    ],
    agent: ['Leg in CollabHub eine Datenbank für unsere Aufgaben an, mit Status und Board-Ansicht.', 'Setz in dieser Datenbank „Räume buchen“ auf Erledigt.']
  },
  {
    id: 'transkript', art: 'transkript', name: 'Transkript', kurz: 'Gespräche mitlesen, Stimmen zuordnen, Fehler korrigieren',
    wofuer: 'Für Mitschriften von Besprechungen. Ein verbundenes Programm oder dein Agent schreibt mit, ihr ordnet gemeinsam zu, wer spricht, und verbessert falsch Verstandenes.',
    bild: 'transkript', alt: 'Transkript im Editor: links die Stimmen mit Namen und einem Vorschlag zum Bestätigen, rechts die Abschnitte mit Zeit, Person und Text.',
    start: ['**Neu → Transkript** wählen und unter **Teilen** freigeben. Oder eine Untertitel-Datei (.vtt, .srt), zum Beispiel aus Teams, über **Neu → Datei importieren** holen.', 'Links den Stimmen Namen geben. Schlägt das Programm einen Namen vor, genügt **Ja** oder **Nein**.', 'Auf einen Abschnitt klicken und den Text verbessern. Enter schließt ab.'],
    teile: [
      ['Gemeinsam korrigieren', ['Mehrere Personen können gleichzeitig arbeiten, auch während die Mitschrift noch läuft. Was ihr korrigiert, überschreibt das Programm nicht mehr.', 'Klick auf den Namen im Abschnitt ordnet nur diesen Abschnitt einer anderen Person zu.', '**Hier teilen** macht ab der Schreibmarke einen eigenen Abschnitt, wenn mittendrin jemand anderes spricht.', 'Bekommt eine Person zwei Stimmen, gib beiden denselben Namen.', 'Oben zeigst du nur eine Person oder alles, was noch keinen Namen hat.']],
      ['Mitnehmen und Datenschutz', ['Im Menü **…**: PDF, Markdown oder Untertitel (.vtt).', 'Einen öffentlichen Link gibt es bewusst nicht, weil im Transkript steht, wer was gesagt hat.', 'CollabHub nimmt selbst nichts auf. Sag allen Beteiligten vorher, dass mitgeschrieben wird und wer mitlesen kann.']]
    ],
    agent: ['Lies dieses Transkript in CollabHub und schreib ein Protokoll mit Beschlüssen und offenen Aufgaben als Text ins selbe Projekt.', 'Korrigiere in diesem Transkript offensichtliche Hörfehler, ohne den Sinn zu ändern.']
  },
  {
    id: 'lerneinheit', art: 'einheit', name: 'Lerneinheit', kurz: 'Unterricht mit Aufgaben zum Prüfen, auch als PDF',
    wofuer: 'Für Unterrichtsmaterial mit Lernzielen, Erklärungen und Aufgaben, die sich selbst prüfen. Daraus wird auf Wunsch ein Arbeitsblatt.',
    bild: 'hilfe-lerneinheit', alt: 'Lerneinheit im Editor: links die Gliederung, in der Mitte die Einheit wie für Lernende, rechts die Felder des gewählten Blocks.',
    start: ['**Neu → Lerneinheit** wählen und den Kopf ausfüllen: Fach, Klasse, Dauer, Lernziele.', 'Mit dem Plus zwischen den Blöcken einen Block einfügen, zum Beispiel Einstieg, Merksatz oder Lückentext.', 'Einen Block anklicken. Rechts stehen seine Felder, Änderungen siehst du sofort.'],
    teile: [
      ['Bearbeiten und ausprobieren', ['Oben wechselst du zwischen **Lernende** und **Lehrkraft** (mit Lösungen und Hinweisen).', 'Aufgaben kannst du beim Bearbeiten gleich selbst lösen und prüfen.', 'Blöcke verschiebst du am Griff oder links in der Gliederung.', 'Ist nichts ausgewählt, zeigt die rechte Seite eine **Prüfliste** mit fehlenden Angaben.']],
      ['Mitnehmen', ['Im Menü **…**: PDF für Lernende und für Lehrkräfte, falls der Druckdienst auf diesem Server eingerichtet ist.', 'Ebenfalls dort: YAML im offenen Lehrwerk-Format, auch zum Wiedereinlesen.', 'Ein öffentlicher Link zeigt die Fassung für Lernende.']]
    ],
    agent: ['Erstelle in CollabHub eine Lerneinheit zu Brüchen für Klasse 6, mit Einstieg, Merksatz und Übungen.']
  },
  {
    id: 'folien', art: 'slides', name: 'Folien', kurz: 'Folien frei gestalten wie in PowerPoint',
    wofuer: 'Für Folien, die du selbst gestaltest: Textfelder, Bilder und Formen setzt du frei. Schneller geht es mit einer „Präsentation“ und ihren Vorlagen.',
    bild: 'kopf-folien',
    start: ['**Neu → Folien** wählen. PowerPoint-Dateien holst du über **Neu → Datei importieren**.', 'Mit **Neue Folie** ein Layout wählen, dann Titel und Text auf der Folie anklicken.', 'Im Reiter **Design** rechts Farben, Schrift, Logo und Fußzeile für alle Folien festlegen.'],
    teile: [
      ['Bearbeiten', ['**Textfeld**, **Bild** und **Form** lassen sich frei verschieben und in der Größe ändern.', '**Aus Gliederung** (Pfeil neben „Neue Folie“) macht aus Stichpunkten einen ganzen Foliensatz.', 'Diagramme und Tabellen kannst du aus einer CollabHub-Tabelle übernehmen.', 'Mit dem FWU-Master stehen weitere Folientypen bereit, zum Beispiel Inhaltsverzeichnis und Galerie.', 'Rechtsklick auf eine Folie links: duplizieren, ausblenden, löschen.', '**Klassifizieren** neben dem Titel kennzeichnet alle Folien.']],
      ['Präsentieren', ['**Präsentieren** startet ab der aktuellen Folie. Im Pfeil daneben: von Anfang an oder mit Referentenansicht.', 'B und W schalten den Bildschirm schwarz oder weiß.']],
      ['Mitnehmen', ['Im Menü **…**: PowerPoint (mit echten, bearbeitbaren Diagrammen) oder PDF.']]
    ],
    tasten: [['F5', 'ab der aktuellen Folie präsentieren'], ['Umschalt + F5', 'von Anfang an präsentieren'], ['⌘/Strg + D', 'Folie in der Leiste duplizieren']],
    agent: ['Mach daraus Folien in CollabHub: fünf Folien mit Sprechernotizen.']
  },
  {
    id: 'app', art: 'app', name: 'App', kurz: 'Kleine Programme, die dein Agent für dich baut',
    wofuer: 'Für kleine Werkzeuge wie Quiz, Abstimmung oder Rechner, die alle gemeinsam benutzen. Den Code schreibt in der Regel dein Agent.',
    bild: 'hilfe-app', alt: 'App im Editor: links der Code, rechts die laufende App.',
    start: ['Deinen Agenten bitten, eine App zu bauen. Von Hand geht es mit **Neu → App**.', 'Oben zwischen **Code**, **Beides** und **App** wechseln.', 'Unter **Teilen** freigeben. Andere sehen gleich die fertige App.'],
    teile: [
      ['Was eine App darf', ['Apps laufen abgeschottet, ohne Zugriff auf deine Anmeldung.', 'Will eine App auf andere Assets zugreifen oder KI nutzen, fragt sie dich vorher. Jede Änderung bestätigst du einzeln.', 'Wem die App gehört, legt unter **Teilen → App-Rechte** fest, was sie höchstens darf.']],
      ['Mitnehmen', ['Im Menü **…**: HTML-Datei, die sich auch wieder importieren lässt.', 'Öffentliche Links gibt es für Apps nicht, weil sie Code ausführen.']]
    ],
    agent: ['Bau in CollabHub eine App: ein Quiz mit zehn Fragen, das die Punkte speichert.']
  },
  {
    id: 'skill', art: 'skill', name: 'Skill', kurz: 'Anleitungen, nach denen Agenten arbeiten',
    wofuer: 'Ein Skill sagt einem Agenten, wie er eine Aufgabe erledigen soll, zum Beispiel „Protokolle in unserem Stil“. Skills stehen unter **Skills** in der Leiste, nicht bei den Assets.',
    bild: 'hilfe-skill', alt: 'Skill im Editor: links die Dateien, in der Mitte die Anleitung, rechts Prüfliste und Freigabe.',
    start: ['In der Leiste **Skills** öffnen und einen neuen Skill anlegen oder ein ZIP importieren.', 'Oben in der Datei Name und Beschreibung eintragen. An der Beschreibung erkennt der Agent, wann er den Skill braucht.', 'Darunter die Anleitung schreiben. Die **Prüfliste** rechts zeigt, was noch fehlt.'],
    teile: [
      ['Freigeben', ['**Geprüft** ist ein Skill, wenn die Besitzer:in und ein Admin dieselbe Fassung freigeben.', 'Nach jeder Änderung ist er wieder ungeprüft. Agenten bekommen dann weiter die zuletzt geprüfte Fassung.']],
      ['Nutzen', ['Im Projekt unter **Skills** verknüpfen: Dann finden ihn die Agenten aller Mitglieder, aber nur in der geprüften Fassung.', 'Als ZIP herunterladen, zum Beispiel für Claude, oder mit der Kommandozeile holen (siehe [Skills](/skills)).']]
    ],
    agent: ['Welche Skills gibt es in CollabHub? Nimm den passenden für dieses Protokoll.']
  }
]

const GEMEINSAM = [
  {
    id: 'suche', symbol: 'search', name: 'Suche', kurz: 'Projekte, Assets und Wörter im Text finden',
    wofuer: 'Die Suche zeigt schon beim Tippen Treffer: Projekte, Assets, deine Agenten und Skills. Sie durchsucht auch die Inhalte und findet nur, was du sehen darfst.',
    bild: 'titelleiste',
    start: ['Oben in das Suchfeld klicken, am Handy und in Assets auf die Lupe. Schneller geht es mit **⌘K** (Mac) oder **Strg+K**.', 'Ein oder mehrere Wörter eintippen. Das Gefundene ist farbig markiert.', 'Mit den Pfeiltasten auswählen und mit **Enter** öffnen.'],
    teile: [
      ['So findest du mehr', ['Die Reihenfolge der Wörter ist egal, ebenso Groß- und Kleinschreibung, Umlaute und Akzente.', 'Bei mehreren Wörtern müssen alle vorkommen.', 'Treffer im Titel stehen vor Treffern im Inhalt.', '**Alle Treffer** führt zur Suchseite mit Filtern für Art, Person und Projekt.']],
      ['Tasten', ['Auch **/** öffnet die Suche, solange du gerade nichts schreibst.', 'In Assets geht **⌘K** oder **Strg+K** ebenfalls. Hast du in einem Text etwas markiert, setzt das Kürzel dort einen Link.', '**⌘Enter** oder **Strg+Enter** öffnet den Treffer in einem neuen Tab, **Esc** schließt die Suche.']],
      ['Zuletzt geöffnet', ['Ohne Eingabe siehst du, was du zuletzt offen hattest, auch von deinen anderen Geräten. Was gerade offen ist, fehlt in der Liste. **Leeren** blendet die Liste in diesem Browser aus.']]
    ],
    agent: ['Such in CollabHub alles zum Thema Wasser und fass mir zusammen, was es schon gibt.']
  },
  {
    id: 'projekte', symbol: 'folder', name: 'Projekte und Ordner', kurz: 'Assets und Menschen zusammenhalten',
    wofuer: 'Ein Projekt bündelt Texte, Tabellen, Folien und alles andere zu einem Thema. Wer Mitglied ist, kann alles darin öffnen und bearbeiten.',
    bild: 'ordner',
    start: ['In der Leiste neben **Projekte** auf das Plus klicken und einen Namen vergeben.', 'Unter **Mitglieder** Personen hinzufügen.', 'Mit **Neu** direkt im Projekt anlegen oder Vorhandenes auswählen.'],
    teile: [
      ['Ordnung halten', ['Assets ziehst du in einen Ordner oder nutzt **… → Verschieben nach**.', 'Löschst du einen Ordner, bleiben seine Assets im Projekt.']],
      ['Favoriten', ['Der **Stern** markiert Assets und Projekte, die du oft brauchst. Du findest ihn in der Asset-Liste, auf Karten, neben dem Titel und im Menü **…**.', 'Favoriten stehen in der Seitenleiste ganz oben, am Handy und auf schmalen Bildschirmen auf der Startseite. In **Assets** zeigt der Filter **Favoriten** nur sie.', 'Deine Favoriten siehst nur du.']],
      ['Zugriff', ['Bekommt oder verliert jemand durch das Verschieben Zugriff, zeigt CollabHub das vorher und fragt nach.', 'Jedes Asset liegt in höchstens einem Projekt.']],
      ['Mitnehmen', ['Im Menü **…** des Projekts: alles als **ein PDF** mit Deckblatt und Inhaltsverzeichnis, als ZIP mit einzelnen PDFs oder als ZIP mit bearbeitbaren Dateien.', 'Apps kommen nicht ins PDF, von Lerneinheiten die Fassung für Lernende.', 'Ebenfalls dort: das Projekt als Vorlage kopieren.']]
    ],
    agent: ['Leg in CollabHub ein Projekt „Projektwoche“ an, mit einem Ablaufplan und einer Materialliste.']
  },
  {
    id: 'teilen', symbol: 'share', name: 'Teilen', kurz: 'Mit Personen, dem Team oder per öffentlichem Link',
    wofuer: 'Neue Assets sind zuerst nur für dich, außer du legst sie in einem Projekt an. Was du freigibst, steht unter **Teilen**.',
    bild: 'oeffentlich',
    start: ['Im Asset oben auf **Teilen** klicken.', 'Eine Person auswählen und **Hinzufügen**, oder **Für alle im Team** ankreuzen.', 'Mit **Link für Mitglieder kopieren** den Link weitergeben. Er öffnet das Asset nur für Berechtigte.'],
    teile: [
      ['Öffentlicher Link', ['Für Menschen ohne Konto, nur zum Lesen. Möglich bei Text, Tabelle, Präsentation, Folien, Datenbank, Lerneinheit und Whiteboard.', 'Er zeigt immer den aktuellen Stand, auch spätere Änderungen. Kommentare, Versionen und Notizen bleiben privat.', 'Auf Wunsch mit Passcode und Ablaufdatum. Zurückziehen geht jederzeit.', 'Keine personenbezogenen Daten öffentlich teilen.']],
      ['Agenten', ['Agenten haben höchstens die Rechte der Person, für die sie arbeiten. Extra freigeben musst du für deinen eigenen Agenten nichts.']]
    ]
  },
  {
    id: 'kommentare', symbol: 'chat', name: 'Kommentare und Agenten', kurz: 'Rückmeldung geben und Aufträge verteilen',
    wofuer: 'Kommentare hängen an einer Stelle, einer Folie oder einem Eintrag. Jeder Kommentar kann zum Auftrag für einen Agenten werden.',
    start: ['Stelle markieren und oben die Sprechblase **Kommentare** öffnen.', 'Kommentar schreiben und **Kommentieren**.', 'Ist etwas geklärt, auf **Erledigt** klicken.'],
    teile: [
      ['An einen Agenten geben', ['**Für Agent kopieren** oben im Asset kopiert Titel, Link und markierte Stelle. Das fügst du bei deinem Agenten ein und schreibst den Auftrag dazu.', '**An Agent** an einem Kommentar macht dasselbe, mit dem Kommentar als Auftrag.', 'Agenten erscheinen mit Namen im Asset. Was sie geändert haben, steht im [Protokoll](/protokoll).']],
      ['Zusammen sprechen', ['**… → Huddle starten**: Wer gerade im selben Asset ist, kann mitsprechen, bis zu sechs Personen.']]
    ]
  },
  {
    id: 'versionen', symbol: 'history', name: 'Versionen und Papierkorb', kurz: 'Früheren Stand ansehen, Gelöschtes zurückholen',
    wofuer: 'CollabHub speichert laufend. Du kannst einen früheren Stand ansehen und zurückholen.',
    bild: 'fassung',
    start: ['Im Asset **… → Versionen** öffnen.', 'Einen Stand anklicken. Nur du siehst ihn, alle anderen arbeiten weiter im aktuellen.', '**Wiederherstellen** holt ihn zurück. Der jetzige Stand wird vorher gesichert.'],
    teile: [
      ['Papierkorb', ['Gelöschtes liegt 30 Tage im [Papierkorb](/papierkorb) und lässt sich dort wiederherstellen. Danach wird es endgültig gelöscht.', 'Solange es dort liegt, kann es niemand öffnen, auch nicht über einen öffentlichen Link.']]
    ]
  },
  {
    id: 'installieren', symbol: 'download', name: 'Als App installieren', kurz: 'CollabHub mit eigenem Symbol und Fenster',
    wofuer: 'Du kannst CollabHub auf Handy, Tablet und Computer wie eine App ablegen. Es öffnet sich dann in einem eigenen Fenster, ohne Adressleiste. Einen App-Store brauchst du nicht.',
    bild: 'installieren',
    start: ['CollabHub im Browser öffnen und anmelden.', 'Je nach Gerät installieren, wie unten beschrieben.', 'Über das neue Symbol öffnen. Fragt die App nach der Anmeldung, meldest du dich dort noch einmal an.'],
    teile: [
      ['Handy und Tablet', ['**iPhone und iPad (Safari):** auf **Teilen**, dann **Zum Home-Bildschirm**.', '**Android (Chrome):** im Menü **⋮** auf **App installieren** oder **Zum Startbildschirm hinzufügen**.']],
      ['Computer', ['**Chrome und Edge:** auf das Installieren-Symbol rechts in der Adressleiste klicken.', '**Mac (Safari):** in der Menüleiste **Ablage → Zum Dock hinzufügen**.']],
      ['In der App anmelden', ['Mit einem Login-Link: Link kopieren, in der App in das Feld auf der Anmeldeseite einfügen. Tippst du den Link an, meldet er dich im Browser an und nicht in der App.', 'Einen Login-Link für dich selbst erzeugst du unter [Agenten](/agenten).']],
      ['Ohne Internet', ['CollabHub braucht eine Verbindung. Ohne Internet siehst du einen Hinweis und kannst es erneut versuchen.', 'Deine Assets werden nicht für die Nutzung ohne Internet auf dem Gerät abgelegt.']]
    ]
  }
]

const BUZZ = [
  {
    id: 'buzz', symbol: 'cloud', name: 'So funktionieren die Plugins', kurz: 'Installieren, verbinden, Zugriff im Kanal',
    wofuer: 'Mit den Plugins öffnest du CollabHub direkt in Buzz, neben dem Chat. Es sind dieselben Assets wie hier im Browser, Änderungen erscheinen sofort auf beiden Seiten.',
    start: ['In Buzz **Settings → Plugins → Manage plugins** öffnen und das Plugin hinzufügen. Die Adresse bekommst du von der Person, die Buzz bei euch betreut.', 'Das Plugin öffnen, **Im Browser verbinden** klicken und hier mit einem Klick bestätigen. Das ist nur einmal nötig.', 'Zurück in Buzz auf **Ich habe verbunden** klicken, dann einen Kanal wählen und loslegen.'],
    teile: [
      ['Wer hat Zugriff?', ['Was du im Plugin anlegst, gehört zum Kanal. Kanalmitglieder mit verbundenem Schlüssel arbeiten mit.', 'Meldet das Plugin eines anderen Mitglieds neue Personen, bestätigt sie die Besitzer:in unter **Teilen** oder bei den Mitgliedern des Projekts.', '**Kanal als Projekt verbinden** fasst alles aus dem Kanal in einem Projekt zusammen.']],
      ['Als PDF speichern', ['In Tabellen, Tickets und Whiteboards klickst du oben auf **PDF**. In Folien steht der Export im Editor, zusammen mit PowerPoint.', 'Der Knopf fehlt? Dann das Plugin in Buzz aktualisieren.']],
      ['Agenten in Buzz', ['Agenten bekommen mit dem Plugin passende Werkzeuge. Auch sie brauchen beim ersten Mal eine Verbindung: Der Agent schickt dir dafür einen Link.', 'Bestätige nur Verbindungen, die du selbst oder dein eigener Agent gestartet hat. Schickt dir eine andere Person so einen Link, bestätige ihn nicht: Sie bekäme Zugriff auf dein Konto.', 'Verbundene Schlüssel siehst und trennst du unter [Agenten](/agenten).']],
      ['Wenn etwas nicht klappt', ['Die Live-Verbindung braucht Node 22 oder neuer auf deinem Rechner. Fehlt es, meldet das Plugin „Node 22 oder neuer nicht gefunden“.', 'Neue Funktionen fehlen? In der Plugin-Verwaltung von Buzz das Plugin aktualisieren.', '**Lösen** öffnet das Asset im Browser, dort geht immer alles.']]
    ]
  },
  {
    id: 'buzz-tabellen', art: 'sheet', name: 'Tabellen', kurz: 'Tabellen des Kanals neben dem Chat',
    wofuer: 'Tabellen mit Formeln, Auswahl-Spalten und bedingter Formatierung, direkt im Kanal.', siehe: 'tabelle',
    start: ['Plugin **Tabellen** öffnen und den Kanal wählen.', 'Neue Tabelle anlegen oder eine vorhandene öffnen.', 'Bearbeiten wie im Browser. Du siehst, wer gerade mitarbeitet.'],
    agent: ['Leg hier im Kanal eine Tabelle mit unseren Terminen an und öffne sie.']
  },
  {
    id: 'buzz-tickets', art: 'db', name: 'Tickets', kurz: 'Aufgaben des Kanals als Kanban-Board',
    wofuer: 'Jeder Kanal hat ein Board mit den Spalten Offen, In Arbeit, Erledigt und Abgebrochen. In CollabHub ist es eine Datenbank.', siehe: 'datenbank',
    bild: 'ticket-verweise',
    start: ['Plugin **Tickets** öffnen und den Kanal wählen.', 'Ticket anlegen, Zuständige und Fälligkeit eintragen.', 'Karte in die nächste Spalte ziehen, sobald sich der Stand ändert.'],
    teile: [['Gut zu wissen', ['Jedes Ticket hat eine Kurz-ID wie #23df51. Damit nennst du es im Chat, auch gegenüber Agenten.', 'Große Aufgaben lassen sich in Untertickets teilen.', 'Tickets können auf Texte, Tabellen und andere Assets verweisen.', 'Kommentare am Ticket gibst du mit **An Agent** als Auftrag weiter.']]],
    agent: ['Leg aus dieser Diskussion Tickets an und übernimm das erste.']
  },
  {
    id: 'buzz-folien', art: 'presenton', name: 'Folien', kurz: 'Präsentationen mit Vorlagen im Kanal',
    wofuer: 'Das Plugin heißt „Folien“, legt aber die Art „Präsentation“ an, also Folien mit fertigen Vorlagen.', siehe: 'praesentation',
    start: ['Plugin **Folien** öffnen und den Kanal wählen.', 'Präsentation anlegen und eine Vorlage wählen.', 'Text auf der Folie anklicken, dann **Präsentieren**.'],
    agent: ['Mach aus diesem Thread eine Präsentation mit sechs Folien und Notizen.']
  },
  {
    id: 'buzz-whiteboards', art: 'tafel', name: 'Whiteboards', kurz: 'Gemeinsam zeichnen, während ihr chattet',
    wofuer: 'Whiteboards des Kanals, live gemeinsam mit allen im Kanal und im Browser.', siehe: 'whiteboard',
    start: ['Plugin **Whiteboards** öffnen und den Kanal wählen.', 'Whiteboard anlegen oder öffnen.', 'Zeichnen. Agenten können Formen, Notizen und Pfeile ergänzen.'],
    teile: [['Gut zu wissen', ['Neue Whiteboards haben auch in Buzz alles aus dem Browser: Vorlagen, Moderation, Abstimmung, Timer, Stift und Laserpointer.', 'Klassische Whiteboards stehen in derselben Liste und öffnen sich wie bisher. Beim Anlegen wählst du bei Bedarf **Whiteboard (klassisch)**.', 'Es öffnet sich nur das klassische Whiteboard? Dann das Plugin in Buzz aktualisieren.']]],
    agent: ['Zeichne den Ablauf, den wir gerade besprochen haben, als Whiteboard.']
  },
  {
    id: 'buzz-kalender', symbol: 'task', name: 'Kalender', kurz: 'Termine im Kanal mit Zusagen im Chat',
    wofuer: 'Termine je Kanal, als Monat oder Liste. Der Kalender liegt nur in Buzz, nicht in CollabHub, und braucht deshalb keine Verbindung.',
    start: ['Plugin **Kalender** öffnen und den Kanal wählen, oder **Alle Kanäle**.', '**Neuer Termin**: Titel, Zeit und Ort eintragen.', 'Mit **Als Karte in den Chat posten** können alle direkt im Chat zusagen.'],
    teile: [['Mit Outlook', ['**In Outlook übernehmen** an der Karte trägt den Termin bei dir ein.', 'Als .ics-Datei geht es auch mit Apple und Google Kalender.', 'Spätere Änderungen in Buzz kommen in Outlook nicht automatisch an.']]],
    agent: ['Leg für Donnerstag um 10 Uhr einen Termin „Planung“ an, eine Stunde.']
  }
]

export const GRUPPEN = [['module', 'Module', 'Was du in CollabHub anlegen kannst.', MODULE], ['gemeinsam', 'Zusammen arbeiten', 'Gilt für alle Module.', GEMEINSAM], ['plugins', 'Plugins für Buzz', 'CollabHub und Kalender direkt im Buzz-Kanal.', BUZZ]]
export const SEITEN = GRUPPEN.flatMap(g => g[3])
// Alte und technische Namen (z. B. /hilfe/sheet aus dem „…“-Menü) führen zur Seite des Moduls
export const findeSeite = id => SEITEN.find(s => s.id === id) || MODULE.find(s => s.art === id) || null

const inline = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>').replace(/\[([^\]]+)\]\((\/[a-z]+)\)/g, '<a href="$2">$1</a>')
const symbol = s => s.art ? kindTile(s.art, 'gross') : `<span class="hsym" aria-hidden="true">${icon(s.symbol, 22)}</span>`
// Bildbeschreibung kommt aus dem Änderungsprotokoll, wenn das Bild dort schon beschrieben ist
const MEDIEN = new Map(CHANGELOG.flatMap(e => e.medien || []).map(m => [m.hell, m]))
export const bildVon = s => s.bild ? { hell: `${s.bild}-light.webp`, dunkel: `${s.bild}-dark.webp`, alt: s.alt || MEDIEN.get(`${s.bild}-light.webp`)?.alt || '' } : null

export const uebersicht = () => GRUPPEN.map(([id, titel, text, seiten]) => `<section id="${id}" class="hgruppe"><h2>${titel}</h2><p class="muted">${text}</p>
    <ul class="hkarten">${seiten.map(s => `<li><a class="hkarte" href="/hilfe/${s.id}">${symbol(s)}<span><b>${esc(s.name)}</b><span class="muted small">${esc(s.kurz)}</span></span></a></li>`).join('')}</ul></section>`).join('\n')

export function seite ({ me, s }) {
  const [gid, gname, , liste] = GRUPPEN.find(g => g[3].includes(s))
  const punkte = l => `<ul>${l.map(t => `<li>${inline(t)}</li>`).join('')}</ul>`
  const bild = bildVon(s)
  const mehr = s.siehe && findeSeite(s.siehe)
  const titel = gid === 'plugins' && s.id !== 'buzz' ? `${s.name} in Buzz` : s.id === 'buzz' ? 'Plugins für Buzz' : s.name
  return layout(`${titel} · Hilfe`, `${top(me)}
<main class="help hseite">
  <p class="small"><a href="/hilfe#${gid}">← Hilfe: ${gname}</a></p>
  <div class="hkopf">${symbol(s)}<h1>${esc(titel)}</h1></div>
  <p class="hwofuer">${inline(s.wofuer)}</p>
  ${mehr ? `<p>Die Bedienung ist dieselbe wie im Browser: <a href="/hilfe/${mehr.id}">Hilfe zu „${esc(mehr.name)}“</a>. Zum Einrichten: <a href="/hilfe/buzz">So funktionieren die Plugins</a>.</p>` : ''}
  <section class="card"><h2>So fängst du an</h2><ol class="steps">${s.start.map((t, i) => `<li><span class="nr" aria-hidden="true">${i + 1}</span><div>${inline(t)}</div></li>`).join('')}</ol></section>
  ${bild ? medium(bild) : ''}
  ${(s.teile || []).map(([t, l]) => `<section><h2>${esc(t)}</h2>${punkte(l)}</section>`).join('\n  ')}
  ${s.tasten ? `<section><h2>Tastenkürzel</h2><dl class="htasten">${s.tasten.map(([k, w]) => `<div><dt><kbd>${esc(k)}</kbd></dt><dd>${esc(w)}</dd></div>`).join('')}</dl></section>` : ''}
  ${s.agent ? `<section><h2>Mit deinem Agenten</h2><p class="muted small">Zum Kopieren und Anpassen.${gid === 'plugins' ? '' : ' Noch nicht verbunden? <a href="/hilfe#einbinden">Agenten einbinden</a>'}</p>${s.agent.map(a => `<div class="los-prompt">${copyRow(a)}</div>`).join('')}</section>` : ''}
  <nav class="hweiter" aria-label="Weitere Hilfe: ${gname}"><h2>Weitere Hilfe</h2><div class="chips">${liste.filter(x => x !== s).map(x => `<a class="chip" href="/hilfe/${x.id}">${esc(x.name)}</a>`).join('')}</div></nav>
</main>`, { script: COPY_SCRIPT })
}
