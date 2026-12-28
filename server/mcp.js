// MCP-Werkzeuge. Jeder Aufruf läuft als Agent im Auftrag einer Person und hat höchstens deren Rechte.
import fs from 'node:fs'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { person, principalOf, personByEmail, humans, save } from './store.js'
import { PUBLIC_URL, createEmbedToken } from './auth.js'
import * as docs from './docs.js'
import * as projects from './projects.js'
import { pdfBereit } from './pdf.js'
import { downloadsOf } from './pages.js'
import * as projectio from './projectio.js'
import * as audit from './audit.js'
import { paginate, DEFAULT_LIMIT, MAX_LIMIT } from '../shared/page.js'
import { headings, findSection } from './mdteile.js'
import { alle, aktive, an, plugin, ausHinweis } from './plugins.js'
import { APP_VERSION } from './version.js'
import * as skills from './skills.js'
import { skillInfo } from '../shared/skillmodel.js'

const ok = (data, extra = {}) => ({ content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }], ...extra })
const fail = (msg) => ({ content: [{ type: 'text', text: msg }], isError: true })
const link = id => `${PUBLIC_URL}/d/${id}`
const UI = 'ui://werkzeuge/view.html'
const UI_MIME = 'text/html;profile=mcp-app'

// Oberfläche für MCP Apps: dieselbe Bündel-Datei wie im Browser, eingebettet
let viewHtml = null
function view () {
  if (viewHtml && process.env.NODE_ENV === 'production') return viewHtml
  const dist = new URL('../dist/', import.meta.url)
  const css = fs.readFileSync(new URL('app.css', dist), 'utf8').replace(/url\(fonts\//g, `url(${PUBLIC_URL}/static/fonts/`)
  const js = fs.readFileSync(new URL('view.js', dist), 'utf8')
  viewHtml = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head>` +
    `<body class="embed"><div id="root"><p class="muted" style="padding:16px">Werkzeug wird geladen…</p></div><script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script></body></html>`
  return viewHtml
}

// Nur lesende Werkzeuge: Clients dürfen sie ohne Rückfrage erlauben, sie landen nicht im Protokoll (Plugins: nurLesend)
const READ = new Set(['project_list', 'project_get', 'project_export', 'export', 'whoami', 'list', 'read', 'open', 'history', 'search', 'activity'])
const DESTRUCTIVE = new Set(['write', 'restore'])

export function buildServer (actor, { via = 'mcp' } = {}) {
  const server = new McpServer({ name: 'collabhub', title: 'CollabHub', version: APP_VERSION }, {
    instructions: 'CollabHub: gemeinsame Werkzeuge für Menschen und Agenten: Texte, Tabellen, Folien, Apps (wie Claude-Artefakte), Datenbanken, Lerneinheiten und Skills. ' +
      'Mehrere Artefakte können zu einem Projekt gehören (project_list, project_get liefert alle auf einmal). ' +
      'Alles ist live geteilt: Menschen sehen im Browser deinen Namen und was du gerade änderst. Lies vor dem Ändern (read), ändere gezielt ' +
      'statt alles zu ersetzen, und nutze comment für Rückfragen. Mit open zeigst du ein Werkzeug direkt im Chat an (wo der Client das kann); ' +
      'nenne Menschen sonst den Link.'
  })
  const principal = principalOf(actor)
  const aktiv = aktive()
  const KIND = z.enum(aktiv.map(p => p.id))
  const ART = z.enum(alle().map(p => p.id)) // Filter: auch Arten, die ausgeschaltet sind
  // kinds: nur diese Arten (Werkzeuge, die ändern); ausgeschaltete sind für Agenten nur lesbar
  const need = (id, kinds) => {
    const meta = docs.getMeta(id)
    if (!meta || !docs.canAccess(actor, meta)) throw new Error(`Dokument ${id} nicht gefunden oder kein Zugriff`)
    const p = plugin(docs.kindOf(meta))
    if (kinds && !kinds.includes(p.id)) throw new Error(`Dieses Werkzeug passt nicht zu „${p.name}“. ${p.hilfe}`)
    if (kinds && !an(p.id)) throw new Error(`${ausHinweis(p.id)} Mit read kannst du es lesen.`)
    return meta
  }
  // handlers: dieselben Werkzeuge für Apps (/api/tool), mit Prüfung der Eingaben
  const handlers = {}
  const pluginLiest = new Set(aktiv.flatMap(p => p.nurLesend || []))
  const liest = name => READ.has(name) || pluginLiest.has(name)
  server.handlers = handlers
  const tool = (name, description, schema, fn, extra = {}) => {
    const run = async (args) => {
      let r
      try { r = await fn(args) } catch (e) { r = fail(e.message) }
      const writes = !liest(name) && !(name === 'app_data' && !args?.set)
      if (writes) {
        const doc = args?.id || r?._meta?.['werkzeuge/embed']?.id
        // gemeinsam: ein Agent ändert, während ein Mensch im Dokument ist, oder ein Mensch arbeitet über die App im Agenten-Chat
        const humanHere = doc && docs.presence(doc).some(u => u.kind !== 'agent')
        const who = via === 'embed' ? 'both' : actor.kind === 'agent' ? (humanHere ? 'both' : 'agent') : 'human'
        audit.log(actor, { tool: name, doc, via, who, ok: !r?.isError, note: r?.isError ? r.content?.[0]?.text : undefined })
      }
      return r
    }
    const obj = z.object(schema)
    handlers[name] = async (args) => { const p = obj.safeParse(args); return p.success ? run(p.data) : fail(`Ungültige Eingabe: ${p.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`) }
    const annotations = { readOnlyHint: liest(name), destructiveHint: DESTRUCTIVE.has(name), openWorldHint: false }
    return server.registerTool(name, { description, inputSchema: schema, annotations, ...extra }, run)
  }
  const opened = (meta, text) => ok(text, {
    structuredContent: { id: meta.id, kind: docs.kindOf(meta), title: meta.title, link: link(meta.id) },
    _meta: { 'werkzeuge/embed': { base: PUBLIC_URL, id: meta.id, kind: docs.kindOf(meta), token: createEmbedToken(actor, meta.id) } }
  })
  const withUi = { _meta: { ui: { resourceUri: UI }, 'ui/resourceUri': UI } }
  // Projekt eines Dokuments, nur wenn actor es sieht
  const ordnerOut = f => ({ id: f.id, name: f.title })
  // Ordner per ID oder Name; wirft, wenn es ihn nicht gibt
  const needFolder = (pr, want) => {
    const f = projects.folder(pr, want) || projects.folders(pr).find(x => x.title.toLowerCase() === String(want).trim().toLowerCase())
    if (!f) throw new Error(`Ordner „${want}“ gibt es in „${pr.title}“ nicht. ${projects.folders(pr).length ? `Vorhanden: ${projects.folders(pr).map(x => x.title).join(', ')}.` : 'Das Projekt hat noch keine Ordner.'} Anlegen mit project_folder.`)
    return f
  }
  const projectRef = m => { const pr = projects.get(m.project); return pr && projects.canSee(actor, pr) ? { id: pr.id, titel: pr.title, ...(projects.folderOf(pr, m) ? { ordner: ordnerOut(projects.folderOf(pr, m)) } : {}) } : null }
  const needProject = id => {
    const pr = projects.get(id)
    if (!pr || !projects.canSee(actor, pr)) throw new Error(`Projekt ${id} nicht gefunden oder du bist kein Mitglied. Siehe project_list.`)
    return pr
  }
  const plink = id => `${PUBLIC_URL}/p/${id}`
  const projectOut = pr => { const sm = projects.summary(actor, pr); return { id: pr.id, titel: sm.title, beschreibung: sm.description, besitzer: sm.owner, mitglieder: sm.members, fuer_alle: sm.team, assets: sm.count, arten: sm.kinds, buzz_kanal: sm.buzz?.channel || null, geaendert: new Date(pr.updated).toISOString(), link: plink(pr.id) } }

  server.registerResource('werkzeuge-view', UI, { mimeType: UI_MIME, description: 'Live-Ansicht eines Werkzeugs (Text, Tabelle, Folien, App)' }, async () => ({
    contents: [{
      uri: UI,
      mimeType: UI_MIME,
      text: view(),
      // Freigaben als einzelne Ursprünge (MCP Apps): Schriften und Medien kommen von hier. Ein bloßes „https:“
      // lehnen strenge Clients (AIS.ChatCraft) ab und es würde Skripte von überall erlauben.
      // Anzeige-Modi schon an der Ressource (ext-apps 2.2, Entwurf der Spezifikation): Der Client weiß vor dem Laden,
      // dass die Ansicht am besten groß aufgeht. Nur ein Wunsch, Clients ohne Unterstützung übergehen ihn.
      _meta: { ui: { prefersBorder: true, availableDisplayModes: ['inline', 'fullscreen'], preferredDisplayMode: 'fullscreen', csp: { connectDomains: [PUBLIC_URL, PUBLIC_URL.replace(/^http/, 'ws')], resourceDomains: [PUBLIC_URL] } } }
    }]
  }))

  tool('whoami', 'Zeigt, als wer du hier arbeitest und für wen.', {}, async () =>
    ok({ du: actor.name, art: actor.kind, im_auftrag_von: principal?.name, oberflaeche: PUBLIC_URL }))

  const PAGE = {
    limit: z.number().int().min(1).max(MAX_LIMIT).optional().describe(`Höchstens so viele (Standard ${DEFAULT_LIMIT}, max. ${MAX_LIMIT})`),
    cursor: z.string().max(200).optional().describe('Für die nächste Seite: next aus der vorigen Antwort')
  }
  tool('list', 'Listet Texte, Tabellen, Folien, Apps, Datenbanken und Lerneinheiten, auf die du Zugriff hast, zuletzt geänderte zuerst. Seitenweise: gibt next zurück, wenn es mehr gibt (dann mit cursor weiterlesen).', { kind: ART.optional(), projekt: z.string().max(40).optional().describe('Nur Artefakte dieses Projekts (ID aus project_list)'), ...PAGE }, async ({ kind, projekt, limit, cursor }) => {
    const page = paginate(docs.listDocs(actor).filter(m => (!kind || docs.kindOf(m) === kind) && (!projekt || m.project === projekt)), { limit, cursor })
    return ok({
      eintraege: page.items.map(m => ({
        id: m.id, art: docs.kindOf(m), titel: m.title, besitzer: person(m.owner)?.name, fuer_alle: m.team, ...(projectRef(m) ? { projekt: projectRef(m) } : {}),
        geaendert: new Date(m.updated).toISOString(), gerade_da: docs.presence(m.id).map(u => u.name), link: link(m.id)
      })),
      gesamt: page.total,
      next: page.next
    })
  })

  const pluginKontext = { z, actor, principal, via, tool, ok, fail, need, needProject, opened, withUi, link, raum: (id, kinds) => { need(id, kinds); return docs.getRoom(id) }, aendern: (room, fn) => { const r = room.doc.transact(fn, { actor: actor.id }); docs.addVersion(room, [actor.id]); return r } }
  tool('create', `Legt ein Werkzeug an und zeigt es an. Arten: ${aktiv.map(p => p.mcpKurz || `${p.id} (${p.kurz || p.name})`).join(', ')}. Besitzer ist die Person, für die du arbeitest.`, {
    // Felder der Arten; bei gleichem Namen gilt das zuerst geladene (eingebaute vor eigenen)
    ...aktiv.toReversed().sort((a, b) => a.eingebaut - b.eingebaut).reduce((f, p) => ({ ...f, ...p.anlegen?.felder }), {}),
    kind: KIND,
    title: z.string(),
    fuer_alle: z.boolean().optional().describe('Für alle im Team sichtbar (Standard: nein)'),
    projekt: z.string().max(40).optional().describe('Direkt in diesem Projekt anlegen (ID aus project_list); alle Mitglieder können dann mitarbeiten'),
    ordner: z.string().max(80).optional().describe('Mit projekt: in diesen Ordner des Projekts legen (ID oder Name)')
  }, async ({ fuer_alle, projekt, ordner, ...args }) => {
    const { kind, title } = args
    const pr = projekt ? projects.get(projekt) : null
    if (projekt && (!pr || !projects.canSee(actor, pr))) return fail(`Projekt ${projekt} nicht gefunden oder du bist kein Mitglied. Siehe project_list.`)
    if (ordner && !pr) return fail('ordner geht nur zusammen mit projekt.')
    const zielOrdner = ordner ? needFolder(pr, ordner) : null
    const p = plugin(kind)
    // bauen liefert { inhalt, antwort?, danach?(meta), ergebnis?(res) } oder wirft; ohne bauen gilt der leere Anfang
    const b = p.anlegen?.bauen ? await p.anlegen.bauen(args, pluginKontext) : { inhalt: p.starter?.(title) || '' }
    const meta = docs.createDoc(actor, title, b.inhalt, kind)
    if (fuer_alle) { meta.team = true; save() }
    if (pr) projects.move(meta, pr, zielOrdner)
    b.danach?.(meta)
    const res = opened(meta, JSON.stringify({ id: meta.id, art: kind, link: link(meta.id), hinweis: p.hilfe, ...b.antwort }, null, 2))
    return b.ergebnis ? b.ergebnis(res) : res
  }, withUi)

  tool('open', 'Zeigt ein Werkzeug live im Chat an (MCP App), damit Menschen zusehen und mitarbeiten können. Gibt auch den Link zurück.', { id: z.string() }, async ({ id }) => {
    const meta = need(id)
    return opened(meta, `„${meta.title}“ ist geöffnet: ${link(id)}`)
  }, withUi)

  tool('read', 'Liest ein Werkzeug: Inhalt (Text, Tabelle mit berechneten Werten, Folien oder App-Code), offene Kommentare und wer gerade darin ist. Große Tabellen: mit range (z. B. "A1:F200") einen Ausschnitt lesen.', {
    id: z.string(), range: z.string().max(40).optional().describe('Nur Tabellen: Bereich wie "A1:F200"')
  }, async ({ id, range }) => {
    const meta = need(id)
    const p = plugin(docs.kindOf(meta))
    if (range && !p.leseBereich) return fail('range gibt es nur für Tabellen.')
    const room = docs.getRoom(id)
    return ok({
      id, art: docs.kindOf(meta), titel: meta.title, link: link(id), ...(projectRef(meta) ? { projekt: projectRef(meta) } : {}), so_aendern: an(p.id) ? p.hilfe : ausHinweis(p.id),
      gerade_da: docs.presence(id), offene_kommentare: docs.comments(id).filter(c => !c.resolved), ...(docs.kindOf(meta) === 'text' && docs.suggestions(id).length ? { offene_vorschlaege: docs.suggestions(id) } : {}),
      ...(p.lesen ? p.lesen(room, { range }) : { inhalt: docs.docText(room) })
    })
  })

  // ---------- Text und App-Code: jede Art mit textInhalt ('markdown' oder 'code') ----------
  const mitText = (...formen) => alle().filter(p => formen.includes(p.textInhalt)).map(p => p.id)
  tool('write', 'Ersetzt den ganzen Inhalt eines Textes (Markdown) oder einer App (HTML). Für kleine Änderungen lieber edit.', {
    id: z.string(), content: z.string()
  }, async ({ id, content: c }) => {
    need(id, mitText('markdown', 'code'))
    const room = docs.getRoom(id)
    docs.checkpoint(room, 'Vor dem Ersetzen durch einen Agenten')
    await docs.agentWrite(id, actor, 0, room.text.length, c)
    const hint = plugin(room.kind).nachSchreiben?.(c) || ''
    return ok(hint ? `Ersetzt. ${hint}` : 'Ersetzt.')
  })

  tool('edit', 'Ersetzt in einem Text oder App-Code eine Stelle, die genau einmal vorkommt.', {
    id: z.string(), find: z.string().min(1), replace: z.string()
  }, async ({ id, find, replace }) => {
    need(id, mitText('markdown', 'code'))
    const md = docs.getRoom(id).text.toString()
    const i = md.indexOf(find)
    if (i < 0) return fail('Stelle nicht gefunden. Erst read aufrufen.')
    if (md.indexOf(find, i + 1) >= 0) return fail('Stelle kommt mehrfach vor. Mehr Kontext angeben.')
    await docs.agentWrite(id, actor, i, i + find.length, replace)
    return ok('Geändert.')
  })

  tool('suggest', 'Text: schlägt Änderungen vor, statt sie gleich zu machen. Menschen sehen sie im Text (neu unterstrichen, gelöscht durchgestrichen) und nehmen sie an oder lehnen ab. Gut, wenn du um Korrektur oder Feedback gebeten wirst oder der Text jemand anderem gehört. Lieber mehrere kleine Vorschläge als ein großer.', {
    id: z.string(),
    vorschlaege: z.array(z.object({ find: z.string().min(1).describe('Stelle, die genau einmal vorkommt'), replace: z.string().max(100000).describe('neuer Text; leer = löschen; zum Ergänzen die Stelle wiederholen und anfügen'), grund: z.string().max(500).optional().describe('ein kurzer Satz, warum') })).max(50).optional(),
    zurueckziehen: z.array(z.string()).max(200).optional().describe('IDs eigener Vorschläge, die wegfallen sollen')
  }, async ({ id, vorschlaege, zurueckziehen }) => {
    need(id, ['text'])
    try { return ok({ vorschlaege: docs.suggest(id, actor, vorschlaege, zurueckziehen), link: link(id) }) } catch (e) { return fail(e.message) }
  })

  tool('replace_section', 'Text: ersetzt den Inhalt unter einer Überschrift (bis zur nächsten gleicher oder höherer Ebene). Die Überschrift bleibt.', {
    id: z.string(), heading: z.string().describe('Text der Überschrift, ohne #'), markdown: z.string()
  }, async ({ id, heading, markdown }) => {
    need(id, mitText('markdown'))
    const md = docs.getRoom(id).text.toString()
    const s = findSection(md, heading)
    if (!s) return fail(`Überschrift „${heading}“ nicht gefunden. Vorhanden: ${headings(md).map(h => h.text).join(' | ')}`)
    const body = '\n' + markdown.trim() + '\n' + (s.end < md.length ? '\n' : '')
    await docs.agentWrite(id, actor, s.bodyStart, s.end, body)
    return ok(`Abschnitt „${s.heading.text}“ ersetzt.`)
  })

  tool('insert', 'Text: fügt Markdown ein, am Ende, am Anfang oder am Ende eines Abschnitts.', {
    id: z.string(), markdown: z.string(),
    where: z.enum(['end', 'start', 'section_end']).optional().describe('Standard: end'),
    heading: z.string().optional().describe('Bei section_end: Überschrift des Abschnitts')
  }, async ({ id, markdown, where = 'end', heading }) => {
    need(id, mitText('markdown'))
    const md = docs.getRoom(id).text.toString()
    let at = md.length
    if (where === 'start') at = 0
    if (where === 'section_end') {
      const s = heading && findSection(md, heading)
      if (!s) return fail('Abschnitt nicht gefunden.')
      at = s.end
    }
    let text = markdown
    if (at > 0 && md[at - 1] !== '\n') text = '\n' + text
    if (!text.endsWith('\n')) text += '\n'
    if (at < md.length) text += '\n'
    await docs.agentWrite(id, actor, at, at, text)
    return ok('Eingefügt.')
  })

  // ---------- Werkzeuge der Arten ----------
  for (const p of aktiv) {
    if (!p.werkzeuge) continue
    if (p.eingebaut) { p.werkzeuge(pluginKontext); continue }
    // Eigene Plugins: Namen beginnen mit der id (keine Überschneidung mit dem Kern), ein Fehler legt den Rest nicht lahm
    const eigenes = (name, ...rest) => {
      if (!String(name).startsWith(`${p.id}_`)) throw new Error(`Werkzeug „${name}“ muss mit „${p.id}_“ beginnen.`)
      return tool(name, ...rest)
    }
    try { p.werkzeuge({ ...pluginKontext, tool: eigenes }) } catch (e) { console.error(`Plugin ${p.id}, Werkzeuge:`, e.message) }
  }

  // ---------- Allgemein ----------
  tool('comment', 'Schreibt einen Kommentar, optional zu einer Stelle (quote: Textstelle oder Zelle wie B4; bei Folien besser slide: Folien-ID oder Nummer ab 1). Gut für Fragen und Vorschläge an Menschen.', {
    id: z.string(), text: z.string(), quote: z.string().optional(), slide: z.string().optional()
  }, async ({ id, text, quote, slide }) => {
    need(id)
    let c
    try { c = docs.addComment(id, actor, quote, text, { slide }) } catch (e) { return fail(e.message) }
    return ok({ kommentar: c.id })
  })

  tool('history', 'Listet die Versionen (wer, wann).', { id: z.string() }, async ({ id }) => {
    need(id)
    return ok(docs.versions(id).map(v => ({ v: v.v, wann: new Date(v.at).toISOString(), wer: v.by.map(b => b.name), notiz: v.note })))
  })

  tool('restore', 'Stellt eine frühere Version wieder her (als neue Änderung, nichts geht verloren).', { id: z.string(), v: z.number().int() }, async ({ id, v }) => {
    need(id)
    let ver; try { ver = docs.restoreVersion(id, actor, v) } catch (e) { return fail(e.message) }
    if (!ver) return fail('Version nicht gefunden.')
    return ok(`Version ${v} wiederhergestellt.`)
  })

  tool('search', 'Sucht in allen Werkzeugen, auf die du Zugriff hast (Titel und Inhalt; Groß-/Kleinschreibung und Umlaute egal; bei mehreren Wörtern müssen alle vorkommen, Reihenfolge egal), zuletzt geänderte zuerst. Gibt Treffer mit Ausschnitt zurück; next, wenn weiter gesucht werden kann (dann mit cursor).', {
    query: z.string().min(2), kind: ART.optional(), ...PAGE
  }, async ({ query, kind, limit, cursor }) => {
    const { hits, next } = docs.searchDocs(actor, query, { kind, limit: Math.min(MAX_LIMIT, limit || 25), cursor })
    hits.forEach(h => { h.link = link(h.id) })
    if (!hits.length) return ok(`Nichts ${cursor ? 'mehr ' : ''}gefunden für „${query}“.`)
    return ok({ treffer: hits, next })
  })

  tool('copy', 'Kopiert ein Werkzeug als Vorlage (Blaupause): neuer Besitzer ist die Person, für die du arbeitest. Bei Apps wird nur der Code kopiert, nicht die gespeicherten Daten.', {
    id: z.string(), title: z.string().optional()
  }, async ({ id, title }) => {
    const src = need(id)
    if (!an(docs.kindOf(src))) return fail(ausHinweis(docs.kindOf(src)))
    const meta = docs.copyDoc(actor, id, title || `${src.title} (Kopie)`)
    return opened(meta, JSON.stringify({ id: meta.id, art: docs.kindOf(meta), link: link(meta.id), kopie_von: id }, null, 2))
  }, withUi)

  tool('activity', 'Protokoll: welche Agenten und Apps zuletzt etwas geändert haben (wer, für wen, welches Werkzeug, wann). Optional nur für ein Dokument.', {
    id: z.string().optional(), limit: z.number().int().min(1).max(200).optional()
  }, async ({ id, limit }) => {
    if (id) need(id)
    const rows = audit.recent({ doc: id, forPerson: id ? undefined : principal?.id, limit: limit || 30 })
    return ok(rows.map(e => ({ wann: new Date(e.at).toISOString(), wer: e.actorName, fuer: e.forName, werkzeug: e.tool, dokument: e.doc, ueber: e.via, ok: e.ok, ...(e.note ? { fehler: e.note } : {}) })))
  })

  tool('rename', 'Benennt ein Werkzeug um (Titel in Übersicht und Kopfzeile).', { id: z.string(), title: z.string().min(1).max(200) }, async ({ id, title }) => {
    const meta = need(id)
    docs.setTitle(meta, title.trim())
    save()
    return ok(`Heißt jetzt „${meta.title}“.`)
  })

  // ---------- Projekte ----------
  tool('project_list', 'Listet Projekte, in denen die Person, für die du arbeitest, Mitglied ist. Ein Projekt hält mehrere Artefakte (Assets) zusammen; alle Mitglieder dürfen an alle Assets.', {}, async () =>
    ok({ projekte: projects.list(actor).map(projectOut) }))

  tool('project_get', 'Liest ein Projekt mit seinen Ordnern und allen Assets in ihrer Reihenfolge: je Asset ID, Ordner, Art, Titel, Link und Kurzinhalt (die ersten Zeichen als Text). Gut, um mit einem Aufruf den ganzen Kontext zu bekommen; Einzelheiten dann mit read.', {
    id: z.string().max(40), kurz: z.number().int().min(0).max(4000).optional().describe('Zeichen Kurzinhalt je Asset (Standard 400, 0 = keiner)')
  }, async ({ id, kurz = 400 }) => {
    const pr = needProject(id)
    const assets = projects.items(actor, pr).map(m => {
      let text = ''
      if (kurz) { try { text = docs.docText(docs.getRoom(m.id)).replace(/\s+/g, ' ').trim() } catch {} }
      return { id: m.id, art: docs.kindOf(m), titel: m.title, ...(projects.folderOf(pr, m) ? { ordner: ordnerOut(projects.folderOf(pr, m)) } : {}), besitzer: person(m.owner)?.name, geaendert: new Date(m.updated).toISOString(), link: link(m.id), ...(kurz ? { kurz: text.length > kurz ? text.slice(0, kurz) + ' …' : text } : {}) }
    })
    const sk = skills.ofProject(pr).map(m => { const a = skills.access(actor, m); const d = a ? skills.delivery(m) : null; const info = d ? skillInfo(d.md) : {}; return { id: m.id, name: info.name || m.title, description: info.description || '', status: d?.status || 'ungeprueft', nutzbar: !!a } })
    return ok({ ...projectOut(pr), ordner: projects.folders(pr).map(f => ({ ...ordnerOut(f), assets: assets.filter(a => a.ordner?.id === f.id).length })), assets, skills: sk })
  })

  tool('project_skill', 'Verknüpft einen Skill mit einem Projekt oder löst ihn (nur die Besitzer:in des Projekts). Verknüpfbar sind eigene Skills und solche, die für alle im Team geteilt sind. Mitglieder bekommen verknüpfte Skills nur lesend und nur in der geprüften Fassung (skill_list, skill_get).', {
    id: z.string().max(40).describe('Projekt-ID'), skill: z.string().min(1).max(200).describe('ID oder name des Skills'), aktion: z.enum(['verknuepfen', 'loesen'])
  }, async ({ id, skill, aktion }) => {
    const pr = needProject(id)
    if (!projects.isOwner(actor, pr)) return fail('Nur die Besitzer:in des Projekts kann Skills verknüpfen oder lösen.')
    const meta = aktion === 'loesen' && (pr.skills || []).includes(skill) ? docs.getMeta(skill) : skills.find(actor, skill)
    if (!meta) return fail(`Skill „${skill}“ nicht gefunden oder kein Zugriff.`)
    try { aktion === 'loesen' ? projects.unlinkSkill(pr, meta.id) : projects.linkSkill(actor, pr, meta) } catch (e) { return fail(e.message) }
    audit.log(actor, { tool: aktion === 'loesen' ? 'projekt_skill_loesen' : 'projekt_skill', doc: meta.id, via: 'mcp', note: pr.id })
    return ok({ projekt: pr.id, skills: skills.ofProject(pr).map(m => ({ id: m.id, titel: m.title })) })
  })

  tool('project_create', 'Legt ein Projekt an. Besitzer ist die Person, für die du arbeitest. Mitglieder per E-Mail (nur bekannte Personen). Danach Assets mit create (projekt) anlegen oder vorhandene mit project_add hineinlegen.', {
    titel: z.string().min(1).max(projects.MAX_TITLE), beschreibung: z.string().max(projects.MAX_DESC).optional(),
    mitglieder: z.array(z.string().max(200)).max(50).optional().describe('E-Mail-Adressen'), fuer_alle: z.boolean().optional()
  }, async ({ titel, beschreibung, mitglieder = [], fuer_alle }) => {
    const unknown = mitglieder.filter(e => !personByEmail(e))
    if (unknown.length) return fail(`Unbekannt: ${unknown.join(', ')}. Nichts wurde angelegt.`)
    const pr = projects.create(actor, { title: titel, description: beschreibung, team: fuer_alle })
    projects.setMembers(pr, mitglieder.map(e => personByEmail(e).id))
    return ok(projectOut(pr))
  })

  tool('project_update', 'Ändert ein Projekt (nur wenn die Person, für die du arbeitest, es besitzt): Titel, Beschreibung, für alle, Mitglieder hinzufügen oder entfernen (E-Mail). Nur angegebene Felder ändern sich.', {
    id: z.string().max(40), titel: z.string().min(1).max(projects.MAX_TITLE).optional(), beschreibung: z.string().max(projects.MAX_DESC).optional(), fuer_alle: z.boolean().optional(),
    hinzufuegen: z.array(z.string().max(200)).max(50).optional().describe('E-Mail-Adressen'), entfernen: z.array(z.string().max(200)).max(50).optional().describe('E-Mail-Adressen')
  }, async ({ id, titel, beschreibung, fuer_alle, hinzufuegen = [], entfernen = [] }) => {
    const pr = needProject(id)
    if (!projects.isOwner(actor, pr)) return fail('Nur die besitzende Person kann das Projekt ändern.')
    const unknown = [...hinzufuegen, ...entfernen].filter(e => !personByEmail(e))
    if (unknown.length) return fail(`Unbekannt: ${unknown.join(', ')}. Nichts wurde geändert.`)
    projects.update(pr, { title: titel, description: beschreibung, team: fuer_alle })
    const drop = new Set(entfernen.map(e => personByEmail(e).id))
    projects.setMembers(pr, [...(pr.members || []), ...hinzufuegen.map(e => personByEmail(e).id)].filter(m => !drop.has(m)))
    return ok(projectOut(pr))
  })

  tool('project_add', 'Legt ein Artefakt in ein Projekt (projekt = ID) oder nimmt es heraus (projekt weglassen). Hineinlegen: nur eigene Artefakte der Person, für die du arbeitest, und nur in Projekte, in denen sie Mitglied ist; ein Artefakt liegt in höchstens einem Projekt. Herausnehmen löscht nichts. In einen Ordner desselben Projekts: project_folder.', {
    id: z.string().max(40), projekt: z.string().max(40).optional(), ordner: z.string().max(80).optional().describe('Mit projekt: Ordner darin (ID oder Name)')
  }, async ({ id, projekt, ordner }) => {
    const meta = need(id)
    const pr = projekt ? needProject(projekt) : null
    if (ordner && !pr) return fail('ordner geht nur zusammen mit projekt.')
    const f = ordner ? needFolder(pr, ordner) : null
    if (f && meta.project === pr.id) projects.setFolder(pr, [meta], f)
    if (pr && meta.project === pr.id) return ok({ id, projekt: projectRef(meta) })
    if (pr && meta.project) return fail(`„${meta.title}“ liegt schon in einem anderen Projekt. Erst herausnehmen (project_add ohne projekt).`)
    if (!projects.canMove(actor, meta, pr)) return fail(pr ? 'Nur eigene Artefakte lassen sich in ein Projekt legen.' : 'Herausnehmen dürfen nur die Besitzer:in des Artefakts und die des Projekts.')
    projects.move(meta, pr, f)
    return ok({ id, titel: meta.title, projekt: projectRef(meta) })
  })

  tool('project_folder', 'Ordner in einem Projekt (eine Ebene, keine Ordner in Ordnern). anlegen (name, optional gleich assets hineinlegen), umbenennen (ordner, name), hineinlegen (ordner, assets), herausnehmen (assets liegen danach direkt im Projekt), loeschen (nur der Ordner, seine Assets bleiben im Projekt). Rechte ändern sich dadurch nie.', {
    id: z.string().max(40).describe('Projekt-ID'), aktion: z.enum(['anlegen', 'umbenennen', 'hineinlegen', 'herausnehmen', 'loeschen']),
    ordner: z.string().max(80).optional().describe('ID oder Name des Ordners'), name: z.string().max(80).optional().describe('Neuer Name'),
    assets: z.array(z.string().max(40)).max(200).optional().describe('IDs von Assets dieses Projekts')
  }, async ({ id, aktion, ordner, name, assets = [] }) => {
    const pr = needProject(id)
    const drin = projects.items(actor, pr)
    const fehlt = assets.filter(a => !drin.some(m => m.id === a))
    if (fehlt.length) return fail(`Nicht in diesem Projekt: ${fehlt.join(', ')}. Erst mit project_add hineinlegen. Nichts wurde geändert.`)
    if (['hineinlegen', 'herausnehmen'].includes(aktion) && !assets.length) return fail('assets fehlt (IDs der Assets).')
    if (['umbenennen', 'hineinlegen', 'loeschen'].includes(aktion) && !ordner) return fail('ordner fehlt (ID oder Name).')
    const metas = drin.filter(m => assets.includes(m.id))
    let f = null
    if (aktion === 'anlegen') f = projects.addFolder(pr, name)
    else if (aktion !== 'herausnehmen') f = needFolder(pr, ordner)
    if (aktion === 'umbenennen') projects.renameFolder(pr, f, name)
    if (aktion === 'loeschen') { const n = projects.removeFolder(pr, f); return ok({ geloescht: f.title, assets_jetzt_direkt_im_projekt: n }) }
    if (metas.length) projects.setFolder(pr, metas, f)
    return ok({ projekt: pr.id, ordner: projects.folders(pr).map(x => ({ ...ordnerOut(x), assets: drin.filter(m => projects.folderOf(pr, m) === x).length })), ...(f ? { link: `${plink(pr.id)}/o/${f.id}` } : {}) })
  })

  tool('project_copy', 'Kopiert ein Projekt als Vorlage (Blaupause): neues Projekt mit Kopien aller Assets, die du siehst, in derselben Reihenfolge. Besitzer ist die Person, für die du arbeitest; Mitglieder, Kommentare, Freigaben und App-Daten kommen nicht mit.', {
    id: z.string().max(40), titel: z.string().min(1).max(projects.MAX_TITLE).optional()
  }, async ({ id, titel }) => {
    const pr = needProject(id)
    const { project: copy, count } = projectio.copyProject(actor, pr, titel)
    return ok({ ...projectOut(copy), kopiert: count, aus: pr.id })
  })

  tool('project_export', 'Gibt den Download-Link für das ganze Projekt als ZIP zurück (jedes Asset im Standardformat: Text .md, Tabelle .xlsx, Folien .pptx, Datenbank .csv, Lerneinheit .yaml, Whiteboard .whiteboard, klassisches Whiteboard .excalidraw, dazu LIESMICH.md). Der Link funktioniert für angemeldete Menschen mit Zugriff.', {
    id: z.string().max(40)
  }, async ({ id }) => {
    const pr = needProject(id)
    return ok({ id: pr.id, titel: pr.title, zip: `${plink(pr.id)}/export.zip`, formate: projectio.FORMAT, ...(pdfBereit() ? { pdf: `Ein PDF für das ganze Projekt oder ein ZIP mit PDFs: Menschen starten es auf der Projektseite (${plink(pr.id)}) im „…“-Menü.` } : {}) })
  })

  tool('export', 'Gibt Download-Links für ein Asset in allen Formaten zurück, die es für seine Art gibt: PDF (Text, Tabelle, Folien, Präsentation, Datenbank, Whiteboard, Skill, Lerneinheit), dazu Word, Excel, PowerPoint, CSV, Markdown und andere. Die Links funktionieren für angemeldete Menschen mit Zugriff.', { id: z.string().max(40) }, async ({ id }) => {
    const meta = need(id)
    const dateien = downloadsOf(docs.kindOf(meta)).filter(([f]) => f !== 'druck').map(([f, was]) => ({ was, link: `${link(id)}/export.${f}` }))
    return ok({ id, titel: meta.title, dateien })
  })

  tool('share', 'Teilt ein Werkzeug (nur wenn die Person, für die du arbeitest, es besitzt): für alle im Team oder mit einer Person per E-Mail.', {
    id: z.string(), fuer_alle: z.boolean().optional(), email: z.string().optional()
  }, async ({ id, fuer_alle, email }) => {
    const meta = need(id)
    if (!docs.isOwner(actor, meta)) return fail('Nur die besitzende Person kann teilen.')
    if (typeof fuer_alle === 'boolean') meta.team = fuer_alle
    if (email) {
      const p = personByEmail(email)
      if (!p) return fail(`Keine Person mit ${email}. Bekannt: ${humans().map(h => h.name).join(', ')}`)
      meta.editors = [...new Set([...(meta.editors || []), p.id])]
    }
    save()
    return ok({ fuer_alle: meta.team, personen: (meta.editors || []).map(e => person(e)?.name) })
  })

  return server
}
