// Vor dem Whiteboard geladen: was es sonst von puter.js erwartet
import { hub } from './netz.js'
if (!hub) { document.body.textContent = 'Dieses Whiteboard öffnet sich nur in CollabHub.'; throw new Error('keine Brücke') }
window.puter = { authToken: 'hub', auth: { isSignedIn: () => true, getUser: async () => ({ uuid: hub.ich.id, username: hub.ich.name }), signIn: async () => {}, signOut () {} }, kv: { get: async () => null, set: async () => {} } }
document.documentElement.dataset.theme = hub.thema()
hub.beiThema(t => { document.documentElement.dataset.theme = t; window.dispatchEvent(new Event('hub-thema')) })
