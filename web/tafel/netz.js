// Brücke zum Editor und Ersatz für den Server von Puter (siehe hub.js)
export const hub = globalThis.window?.frameElement?.hub || null
// Muss wie eine Puter-Adresse aussehen (workerURL prüft das); angefragt wird sie nie
export const SERVER = 'https://collabhub.puter.work'
const nur = new Error('Das gibt es in CollabHub nicht.')

// Was das Whiteboard sonst seinen Server fragt
export async function call (puter, server, { op }) {
  if (op === 'members') return { members: hub.leute().map(p => ({ uuid: p.id, username: p.name, role: p.rolle })), colleagues: [] }
  if (['export', 'leave', 'history.restored'].includes(op)) return {}
  throw nur
}
export const deploy = async () => { throw nur }
export const refreshDeployment = async () => {}
