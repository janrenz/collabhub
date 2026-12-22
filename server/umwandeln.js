// „Folien“ in „Präsentation“ umwandeln: immer als neues Asset daneben, das Original bleibt unverändert.
import * as docs from './docs.js'
import * as projects from './projects.js'
import * as presenton from './presenton.js'
import { ausFolien, zuPresenton } from '../shared/foliensatz.js'
import { save } from './store.js'

// slides: Folien im Format der Art „slides“. Rückgabe: { inhalt, hinweise } für die Art „presenton“
export function folienZuPraesentation (slides, theme = {}, vorlage) {
  if (vorlage && !presenton.hasTemplate(vorlage)) throw new Error(`Vorlage ${vorlage} gibt es nicht. Mögliche: ${presenton.listTemplates().map(x => x.id).join(', ')}`)
  const { satz, hinweise } = ausFolien(slides, theme, vorlage)
  const r = zuPresenton(satz, presenton.loadTemplate)
  return { inhalt: JSON.stringify(r.deck), hinweise: [...hinweise, ...r.hinweise] }
}

export function wandleUm (actor, meta, { vorlage } = {}) {
  const room = docs.getRoom(meta.id)
  const r = folienZuPraesentation(room.slides.toArray().map(m => m.toJSON()), docs.themeOf(meta.id), vorlage)
  const neu = docs.createDoc(actor, `${meta.title} (Präsentation)`, r.inhalt, 'presenton')
  neu.umgewandeltAus = meta.id
  // Ins selbe Projekt, wenn die Person dort Mitglied ist; einzelne Freigaben kommen nicht mit
  const pr = projects.get(meta.project)
  if (pr && !pr.trashed && projects.canSee(actor, pr)) projects.move(neu, pr, projects.folderOf(pr, meta) || null)
  save()
  if (room.comments.length) r.hinweise.push('Kommentare bleiben an den ursprünglichen Folien.')
  return { meta: neu, hinweise: r.hinweise }
}
