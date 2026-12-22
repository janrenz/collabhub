// Eingabefelder, die mehrere Plugins in ihren MCP-Werkzeugen nutzen.
import { z } from 'zod'
import { KLASSEN } from '../shared/klassifizierung.js'

export const KLASSE = z.enum(['', ...Object.keys(KLASSEN)]).optional().describe(`Klassifizierung des ganzen Satzes, steht auf jeder Folie: ${Object.entries(KLASSEN).map(([k, l]) => `${k} = ${l}`).join(', ')}, "" = keine. Nur setzen, wenn ein Mensch die Stufe nennt.`)
