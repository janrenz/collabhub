// Art „app“: eine HTML-Datei mit gemeinsamem Speicher, läuft abgeschottet (shared/sandbox.js).
import { z } from 'zod'
import * as docs from '../../server/docs.js'
import { appThumb, shotThumb } from '../../server/thumbs.js'
import { APP_BASE, APP_GUIDE } from '../../shared/app-guide.js'
import { textDatei } from '../text/plugin.js'

// Apps ohne collabhub-Speicher verlieren ihren Zustand beim Neuladen (Zähler, Listen …). Hinweis an den Agenten.
export function appStateHint (html) {
  const code = String(html || '')
  const interactive = /<script\b|\son(click|input|change|submit)\s*=/i.test(code)
  if (!interactive || /collabhub\.(get|set|mine|entries|keys)|werkzeuge\.(get|set)/.test(code)) return ''
  return 'Achtung: Die App speichert nichts. Variablen und der Seiteninhalt gehen beim Neuladen verloren. Zustand, der bleiben soll (Zähler, Einträge, Stimmen), mit await collabhub.set(key, value) speichern, beim Start mit await collabhub.get(key) laden und mit collabhub.onChange live halten. Siehe app_guide.'
}

export default {
  id: 'app', rang: 80, name: 'App', plural: 'Apps', zeichen: '⧉', symbol: 'app', kurz: 'Kleine Programme vom Agenten',
  textInhalt: 'code',
  tour: ['Kleine Anwendungen wie Quiz, Umfrage oder Rechner, die alle gemeinsam benutzen.', 'Bau in CollabHub eine App: ein Quiz mit zehn Fragen, das die Punkte speichert.'],
  mcpKurz: 'app (HTML-App wie ein Claude-Artefakt)',
  hilfe: 'Eine HTML-Datei (mit <style> und <script>), läuft abgeschottet wie ein Claude-Artefakt. Gemeinsamer Speicher für alle, die die App offen haben: await collabhub.get(key), await collabhub.set(key, value), collabhub.onChange(fn); pro Person collabhub.mine.get/set; KI collabhub.llm.complete(prompt); Werkzeuge collabhub.tools.call(name, args), vorher in <meta name="collabhub-tools" content="list,read"> erklären. Kein Netzwerkzugriff nach außen. Vor dem Bauen app_guide lesen (Regeln + Grundgerüst hell/dunkel). Ändern mit write oder edit.',
  starter: t => APP_BASE(t),
  lesen: room => ({ code: room.text.toString(), daten: room.data.toJSON() }),
  // Öffentlich teilen geht nicht: Apps führen Code aus
  nichtOeffentlich: 'Apps lassen sich noch nicht öffentlich teilen, weil sie Code ausführen.',
  vorschau: (c, meta) => shotThumb(meta.id) || appThumb(c.text),
  downloads: [['html', 'HTML-Datei']],
  dateiname: 'app',
  exporte: {
    // App-Code nur als Download, nie hier ausführen (sie läuft nur abgeschottet im Editor)
    html: ({ room }) => ({ typ: 'text/html; charset=utf-8', kopf: { 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': 'sandbox' }, daten: room.text.toString() })
  },
  zip: 'html',
  // CollabHub-Datei: gemeinsamer Speicher der App (nicht der persönliche einzelner Personen)
  zusatz: room => (room.data.size ? { daten: room.data.toJSON() } : null),
  zusatzLaden (room, z) { for (const [k, v] of Object.entries(z.daten || {})) room.data.set(k, v) },
  importe: [{
    endungen: ['html', 'htm'], hinweis: '.html',
    lesen ({ buf, name }) { const src = textDatei(buf); return { titel: /<title>([^<]{1,200})<\/title>/i.exec(src)?.[1].trim() || name || 'Import', inhalt: src } }
  }],
  nachSchreiben: appStateHint,
  anlegen: {
    felder: { html: z.string().optional().describe('app: vollständige HTML-Datei. Zustand, der bleiben soll, mit collabhub.get/set speichern, nicht nur in Variablen.') },
    bauen ({ title, html }) { const inhalt = html || APP_BASE(title); const achtung = appStateHint(inhalt); return { inhalt, ...(achtung ? { antwort: { achtung } } : {}) } }
  },
  nurLesend: ['app_guide'],
  werkzeuge ({ tool, need, ok, actor }) {
    tool('app_guide', 'Leitfaden für Apps (Art app): was die abgeschottete Umgebung erlaubt, die Schnittstelle collabhub.*, Gestaltungsregeln und ein Grundgerüst (HTML, hell/dunkel) zum Weiterbauen. Vor dem Bauen einer App lesen.', {}, async () =>
      ok(`${APP_GUIDE}\n## Grundgerüst\n\n\`\`\`html\n${APP_BASE('Titel')}\`\`\`\n`))

    tool('app_data', 'App: liest oder setzt den gemeinsamen Speicher einer App (dieselben Schlüssel wie collabhub.get/set in der App). Ohne set nur lesen.', {
      id: z.string(), set: z.record(z.string(), z.any()).optional().describe('{"schluessel": Wert}; Wert null löscht')
    }, async ({ id, set }) => {
      need(id, ['app'])
      const room = docs.getRoom(id)
      if (set) room.doc.transact(() => { for (const [k, v] of Object.entries(set)) { if (v === null) room.data.delete(k); else room.data.set(k, v) } }, { actor: actor.id })
      return ok(room.data.toJSON())
    })
  }
}
