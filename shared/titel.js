// Titel im Browser-Tab, für Server und Editor gleich: das Genaueste zuerst, dann der Bereich, am Ende „CollabHub“.
export const ARTEN = { text: 'Text', sheet: 'Tabelle', slides: 'Folien', app: 'App', db: 'Datenbank', einheit: 'Lerneinheit', tafel: 'Whiteboard', board: 'Whiteboard (klassisch)', presenton: 'Präsentation', skill: 'Skill', transkript: 'Transkript' }
export const seitenTitel = (...teile) => [...teile.map(t => String(t ?? '').trim()).filter(Boolean), 'CollabHub'].join(' · ')
export const dokTitel = (title, kind, zusatz = '') => `${String(title || '').trim() || 'Ohne Titel'} · ${zusatz || ARTEN[kind] || 'Text'}`
// Nachricht über die Verbindung des Dokuments: neuer Titel (nur an Clients, die beim Verbinden titel=1 sagen)
export const MSG_TITEL = 9
