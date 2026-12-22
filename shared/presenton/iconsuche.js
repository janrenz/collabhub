// Icon-Suche für Präsentationen: findet Phosphor-Icons (presenton/_shared/icons/index.json: Name -> englische Stichwörter)
// auch mit deutschen Wörtern. DE: deutsche Wörter (mit / getrennt) -> Icon-Namen oder englische Stichwörter.
const DE = `
schule/unterricht/klassenzimmer: chalkboard-teacher chalkboard graduation-cap student backpack books
lehrkraft/lehrer/lehrerin/lehrkräfte: chalkboard-teacher lectern
schüler/schülerin/lernende/kind/kinder: student backpack baby users
lernen/bildung/wissen: graduation-cap book-open brain lightbulb student
studium/abschluss/universität/hochschule: graduation-cap certificate
prüfung/test/klausur/klassenarbeit: exam list-checks clipboard-text
zeugnis/zertifikat/urkunde: certificate seal-check medal
note/noten/musik/lied: music-note music-notes exam
buch/bücher/lesen/bibliothek: book books book-open bookmark
tafel: chalkboard
stundenplan/kalender/termin/datum: calendar
ferien/urlaub/strand: umbrella island sun suitcase
pause: pause coffee
uhr/uhrzeit/zeit/dauer: clock timer hourglass watch
frist/wecker/erinnerung: alarm bell clock-countdown
ki/künstliche/intelligenz: brain robot sparkle head-circuit cpu circuitry
roboter: robot
computer/rechner/pc: desktop laptop monitor
laptop/notebook: laptop
tablet/ipad: device-tablet
handy/smartphone/telefon: device-mobile phone
internet/web/welt/global: globe
netzwerk/vernetzung/verbindung: network share-network plugs-connected graph link
wlan/funk: wifi broadcast
server/datenbank/daten: database hard-drives chart-bar
cloud/wolke: cloud
programmieren/software: code terminal
fehler/käfer: bug warning x-circle
sicherheit/schutz/datenschutz: shield lock fingerprint
schloss/passwort/gesperrt: lock password key
schlüssel: key
burg: castle
idee/einfall/glühbirne/licht: lightbulb lamp
ziel/ziele/zielscheibe: target crosshair flag
strategie/plan/planung: strategy path map-trifold kanban
weg/route/pfad: path signpost road-horizon
karte/landkarte/ort/standort: map-pin map-trifold compass
kompass/richtung/orientierung: compass signpost
start/rakete/loslegen: rocket play
wachstum/steigerung/erfolg/mehr: trend-up chart-line-up plant trophy
rückgang/weniger: trend-down chart-line-down
diagramm/statistik/auswertung/zahlen: chart
tabelle: table
prozent: percent
geld/kosten/preis/finanzen/budget: money coins wallet currency-eur piggy-bank
euro: currency-eur
sparen/sparschwein: piggy-bank
bank: bank
rechnung/quittung/beleg: invoice receipt
einkauf/einkaufen/kaufen/warenkorb: shopping-cart basket shopping-bag
geschenk: gift
menschen/personen/leute/team/gruppe/gemeinschaft: users users-three users-four hands-clapping
mensch/person/benutzer/nutzer/nutzerin: user person
familie/eltern/elternteil: users-three baby house
zusammenarbeit/partnerschaft/kooperation/vertrag: handshake users-three puzzle-piece
hilfe/unterstützung/beratung: lifebuoy hand-heart question headset
frage/fragen: question chat
antwort/gespräch/dialog/diskussion/reden/chat: chat chats
sprechblase/kommentar/rückmeldung/feedback: chat-text chat-circle star
nachricht/mail/e-mail/brief/post: envelope paper-plane mailbox
senden/abschicken: paper-plane share
teilen: share share-network
sprache/übersetzen/übersetzung/fremdsprache: translate globe chat-text
mikrofon/sprechen/aufnahme: microphone record
hören/zuhören/ohr/kopfhörer/inklusion: ear headphones wheelchair person-arms-spread
lautsprecher/ton/laut: speaker
video/film/kamera: video film camera
bild/foto/bilder: image camera
präsentation/vortrag/folie/folien: presentation projector-screen slideshow
zeitung/neuigkeiten/nachrichten/presse: newspaper megaphone
ankündigung/werbung/megafon: megaphone
dokument/datei/text/bericht: file file-text article
ordner/ablage: folder archive
liste/aufgaben/aufgabe/checkliste: list-checks clipboard-text check-square
haken/fertig/erledigt/richtig/ja: check check-circle seal-check
falsch/nein/kreuz/schließen: x x-circle
verbot/verboten: prohibit
achtung/warnung/gefahr/risiko: warning siren
information/hinweis: info
suche/suchen/lupe/forschung/untersuchen: magnifying-glass microscope binoculars
fernglas/ausblick/beobachten: binoculars eye
auge/sehen/sichtbar: eye eyeglasses
einstellungen/zahnrad/technik/prozess: gear sliders
werkzeug/werkzeuge/reparatur/reparieren: wrench hammer toolbox screwdriver
bauen/baustelle/bau: hard-hat crane bulldozer traffic-cone
stift/schreiben/bearbeiten: pencil pen note-pencil
malen/kunst/farbe/pinsel: palette paint-brush
lineal/geometrie: ruler triangle compass-tool
mathe/mathematik/rechnen/taschenrechner: calculator math-operations function pi
physik/atom: atom magnet lightning
chemie/labor/experiment/versuch: flask test-tube atom
biologie/pflanze/pflanzen: plant leaf dna microscope
natur/umwelt/blatt/nachhaltigkeit: leaf tree recycle plant
recycling/kreislauf/wiederholen: recycle arrows-clockwise repeat
baum/wald: tree
blume/blüte: flower
tier/tiere/hund/katze/pferd/fisch/vogel: paw-print dog cat horse fish bird
hund: dog
katze: cat
pferd: horse
fisch: fish
vogel: bird
hase: rabbit
kuh: cow
schmetterling: butterfly
essen/mensa/restaurant/kochen: fork-knife bowl-food chef-hat cooking-pot
trinken/getränk/kaffee/tee: coffee beer-bottle tea-bag
apfel/obst/gemüse: orange carrot cherries avocado
brot: bread
kuchen/geburtstag/feier/fest/party: cake confetti balloon cheers
wetter/sonne: sun cloud-sun
regen/regenschirm: cloud-rain umbrella
schnee/winter: snowflake
sturm/wind: wind tornado hurricane
temperatur/thermometer: thermometer
wasser/tropfen/meer/welle/wellen: drop waves
feuer/flamme/energie: fire lightning flame
strom/blitz/elektrizität: lightning plug battery
batterie/akku: battery
solar/erneuerbar: solar windmill
berg/berge/geografie: mountains globe-hemisphere-east
erde/planet/weltraum/weltall: planet globe rocket
mond/nacht: moon
stern/sterne/bewertung/favorit: star
herz/liebe/mögen: heart
lachen/freude/glücklich/smiley/gefühl/gefühle: smiley
traurig: smiley-sad
wütend: smiley-angry
daumen/gut/gefällt: thumbs-up
schlecht: thumbs-down
hand/hände: hand hands
applaus/klatschen: hands-clapping
gesundheit/arzt/ärztin/krankenhaus/medizin: heartbeat first-aid hospital stethoscope pill
erste: first-aid
sport/fußball/ball: soccer-ball basketball person-simple-run barbell
laufen/rennen: person-simple-run sneaker
schwimmen: person-simple-swim swimming-pool
fahrrad/rad: bicycle person-simple-bike
auto/verkehr: car traffic-signal
bus/schulbus: bus
zug/bahn/bahnhof: train
flugzeug/reise/reisen/fliegen: airplane suitcase
schiff/boot: boat sailboat
lkw/lieferung/transport: truck package
paket/kiste: package
haus/zuhause/startseite: house
gebäude/firma/unternehmen/büro/stadt: buildings building-office city
fabrik/industrie/wirtschaft: factory storefront
geschäft/laden: storefront
arbeit/beruf/koffer: briefcase suitcase
kirche/religion: church mosque synagogue hands-praying
gericht/recht/gesetz/justiz/urteil: gavel scales
politik/staat/demokratie/regierung: bank gavel megaphone flag
waage/gerechtigkeit/vergleich/ausgleich: scales
wahl/abstimmung: check-square hand-palm
frieden: peace bird
geschichte/vergangenheit: clock-counter-clockwise scroll castle-turret
pokal/sieg/gewinnen/gewinner: trophy medal crown
medaille/auszeichnung: medal seal
krone: crown
spiel/spielen/spiele: game-controller puzzle-piece dice
puzzle/baustein: puzzle-piece
würfel: dice cube
theater/maske: mask
gitarre/instrument: guitar piano-keys
pfeil/pfeile: arrow
hoch/oben: arrow-up
runter/unten: arrow-down
links: arrow-left
rechts/weiter: arrow-right
zurück: arrow-left arrow-u-up-left
treppe/stufen/stufe: stairs steps
leiter: ladder
brücke: bridge
tür/eingang/ausgang: door sign-in sign-out
fenster: app-window
stuhl/sitzen: chair
bett/schlafen/schlaf: bed moon
lampe: lamp
müll/löschen/abfall: trash
herunterladen: download
hochladen: upload
drucken/drucker: printer
speichern: floppy-disk
kopieren: copy
verknüpfung: link
büroklammer/anhang: paperclip
glocke/benachrichtigung: bell
fahne/flagge/meilenstein: flag
anker: anchor
magnet: magnet
filter/trichter: funnel
gehirn/denken/kopf: brain head-circuit lightbulb
fuß/spur/fußabdruck: footprints
unendlich: infinity
kreis: circle
quadrat/viereck/rechteck: square rectangle
dreieck: triangle
geist/gespenst: ghost
barrierefrei/barrierefreiheit/rollstuhl: wheelchair person-arms-spread
migration/vielfalt/diversität: globe-hemisphere-east users-four rainbow
regenbogen: rainbow
abzeichen/ausweis: identification-card identification-badge
unterschrift: signature
stempel: stamp
`
const norm = s => String(s || '').toLowerCase().replace(/\u00ad/g, '').trim()
const eintraege = DE.trim().split('\n').map(z => { const [a, b] = z.split(': '); return [norm(a).split('/'), b.split(' ')] })

/** Vorschläge, solange nichts gesucht ist */
export const BELIEBT = ['graduation-cap', 'student', 'chalkboard-teacher', 'book-open', 'lightbulb', 'target', 'rocket', 'users-three', 'handshake', 'chat-circle', 'calendar', 'clock', 'check-circle', 'warning', 'question', 'info', 'chart-bar', 'trend-up', 'magnifying-glass', 'gear', 'shield-check', 'globe', 'heart', 'star', 'flag', 'puzzle-piece', 'brain', 'robot', 'laptop', 'leaf']

/** Icon-Namen zu einer Suche (deutsch oder englisch), beste zuerst. icons: { name: 'stichwörter' } */
export function sucheIcons (icons, suche, max = 120) {
  const woerter = norm(suche).split(/[\s,-]+/).filter(Boolean)
  if (!woerter.length) return BELIEBT.filter(n => n in icons).slice(0, max)
  const punkte = new Map()
  for (const [name, tags] of Object.entries(icons)) {
    let summe = 0
    for (const w of woerter) {
      let p = 0
      const teil = name.split('-')
      if (name === w) p = 100
      else if (teil.includes(w)) p = 80 - teil.length
      else if (w.length > 1 && teil.some(t => t.startsWith(w))) p = 60 - teil.length
      else if (w.length > 2 && tags.split(' ').some(t => t.startsWith(w))) p = 30
      for (const [de, en] of eintraege) {
        const genau = de.includes(w)
        if (!genau && !(w.length > 2 && de.some(d => d.startsWith(w)))) continue
        en.forEach((e, i) => {
          if (name === e) p = Math.max(p, (genau ? 95 : 55) - i)
          else if (name.startsWith(e + '-')) p = Math.max(p, (genau ? 70 : 40) - i - teil.length)
        })
      }
      if (!p) { summe = 0; break } // jedes Wort muss passen
      summe += p
    }
    if (summe) punkte.set(name, summe)
  }
  return [...punkte].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(([n]) => n)
}
export const iconPfad = name => `/static/icons/bold/${name}-bold.svg`
export const iconAus = pfad => /\/icons\/[a-z]+\/([a-z0-9-]+?)-bold\.svg/.exec(String(pfad || ''))?.[1] || ''
