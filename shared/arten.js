// Arten aus eigenen Plugins auf Server und Client bekannt machen (Name für Titel, Symbol für Kacheln).
import { ARTEN } from './titel.js'
import { KIND_ICON } from './icons.js'

export function ergaenzeArt ({ id, name, symbol }) {
  if (!Object.hasOwn(ARTEN, id)) ARTEN[id] = name
  if (!Object.hasOwn(KIND_ICON, id)) KIND_ICON[id] = symbol || 'file'
}
